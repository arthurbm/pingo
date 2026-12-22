import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

/**
 * What must stay true while the page moves. How the movement looks is judged by
 * watching recordings, and not here.
 */
const PHONE = { height: 844, width: 390 };
const DESKTOP = { height: 900, width: 1440 };
const ON_THE_LETTER = "on the letter";
const SWITCH = /movimento/u;

/** Opens the page and waits until Pingo is the one that moves. */
const open = async (page: Page, address = "/pt/") => {
  await page.goto(address);
  await expect(pingo(page)).toBeVisible();
};

const pingo = (page: Page) => page.locator("[data-stage] [data-part=actor]");

/**
 * Where Pingo is, seen from the "ı" of a word he should complete: in widths of
 * the letter to the side, and in heights above it. Zero and zero is on top.
 */
const offTheLetter = (page: Page, scene: string, index = 0) =>
  page.evaluate(
    ({ index: at, name }) => {
      const seen = (node: Element) => node.getClientRects().length > 0;
      const letter = [
        ...document.querySelectorAll(
          `[data-scene="${name}"] .letter[data-letter="ı"]`
        ),
      ].filter(seen)[at];
      const him = document.querySelector("[data-part=actor]");
      if (!(letter && him)) {
        return "nobody";
      }
      const stem = letter.getBoundingClientRect();
      const body = him.getBoundingClientRect();
      const em = Number.parseFloat(getComputedStyle(letter).fontSize);
      // In Atkinson 800 the top of "ı" is .334 em below the top of its line.
      const top = stem.top + 0.334 * em;
      const middle = stem.left + 0.149 * em;
      const isOver = Math.abs(body.left + body.width / 2 - middle) < 0.04 * em;
      const isOn =
        Math.abs(body.top + body.height * 0.92 - top) < Math.max(4, 0.04 * em);
      // The corners above his tip are empty.
      const isInView =
        body.top > body.height * -0.06 && body.bottom < innerHeight + 1;
      return isOver && isOn && isInView ? "on the letter" : "somewhere else";
    },
    { index, name: scene }
  );

/** Every Pingo that somebody would see right now. */
const pingosInView = (page: Page) =>
  page.locator("[data-pingo]").evaluateAll(
    (all) =>
      all.filter((node) => {
        const box = node.getBoundingClientRect();
        return (
          node.checkVisibility({ visibilityProperty: true }) &&
          box.bottom > 0 &&
          box.top < innerHeight
        );
      }).length
  );

/** Whether the paper of the computer can be seen, with its text. */
const isShown = (page: Page) =>
  page
    .locator(".screen .paper")
    .evaluate((paper) => getComputedStyle(paper).opacity === "1");

const showWord = (page: Page, scene: string) =>
  page
    .locator(`[data-scene="${scene}"] [data-spot]:visible`)
    .first()
    .evaluate((spot) => {
      const box = spot.getBoundingClientRect();
      scrollBy(0, box.top - innerHeight * 0.4);
    });

for (const [name, viewport] of Object.entries({
  desktop: DESKTOP,
  phone: PHONE,
})) {
  test(`one Pingo lands on the word in view after any jump on a ${name} @path`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await open(page);
    await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);

    await page.keyboard.press("End");
    await expect.poll(() => offTheLetter(page, "go")).toBe(ON_THE_LETTER);
    expect(await pingosInView(page)).toBe(1);

    // Again before he had the time to arrive, and back.
    await showWord(page, "pile");
    await showWord(page, "off");
    await expect.poll(() => offTheLetter(page, "off")).toBe(ON_THE_LETTER);
    expect(await pingosInView(page)).toBe(1);

    await page.keyboard.press("Home");
    await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
    expect(await pingosInView(page)).toBe(1);
  });
}

test("he stays on his letter when the screen turns or gets another size", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await showWord(page, "off");
  await expect.poll(() => offTheLetter(page, "off")).toBe(ON_THE_LETTER);
  for (const size of [{ height: 390, width: 844 }, DESKTOP, PHONE]) {
    // biome-ignore-start lint/performance/noAwaitInLoops: one size, then the next.
    await page.setViewportSize(size);
    await showWord(page, "off");
    await expect.poll(() => offTheLetter(page, "off")).toBe(ON_THE_LETTER);
    // biome-ignore-end lint/performance/noAwaitInLoops: one size, then the next.
  }
});

/** The still page: a Pingo in each scene, and none that moves. */
const expectStill = async (page: Page) => {
  await expect(pingo(page)).toBeHidden();
  const scenes = page.locator("[data-scene]");
  for (const scene of await scenes.all()) {
    // biome-ignore lint/performance/noAwaitInLoops: one scene at a time.
    await expect(scene.locator("[data-pingo]:visible")).toHaveCount(1);
  }
};

test("less motion shows the still scenes, also when it is asked for later", async ({
  page,
}) => {
  await open(page);
  await showWord(page, "pile");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectStill(page);
  await expect(page.getByRole("button", { name: SWITCH })).toHaveCount(0);
  // The same scene is still the one on the screen.
  await expect(page.locator('[data-scene="pile"] h2')).toBeInViewport();

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(pingo(page)).toBeVisible();
  await expect.poll(() => pingosInView(page)).toBe(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expectStill(page);
});

test("a control stops all the motion, and this browser remembers", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Parar o movimento" }).first().click();
  await expectStill(page);
  await page.reload();
  await expectStill(page);
  await page.getByRole("button", { name: "Ligar o movimento" }).last().click();
  await expect(pingo(page)).toBeVisible();
  await page.reload();
  await expect(pingo(page)).toBeVisible();
});

test("what the visitor wrote is on the computer, however its trip ends @path", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await open(page);
  const field = page.getByLabel("Sua ideia");
  const send = page.getByRole("button", { name: "Levar para o computador" });
  const arrived = page.locator("[data-arrived]");
  const long = `${"não cabe numa linha 🎏 ".repeat(90)}fim`;
  // With both devices in view. Browsers differ in how far they scroll to a field.
  await page
    .locator(".there")
    .evaluate((computer) => computer.scrollIntoView({ block: "end" }));
  await field.fill(long);
  await send.click();
  // The one who cannot wait sends another before the first one lands.
  await field.fill("  a segunda");
  await send.click();
  expect(await arrived.evaluate((node) => node.textContent)).toBe(
    "  a segunda"
  );
  await expect.poll(() => isShown(page)).toBe(true);
  await expect.poll(() => offTheLetter(page, "flight", 1)).toBe(ON_THE_LETTER);

  await field.fill("terceira");
  await send.click();
  await showWord(page, "pile");
  await expect.poll(() => offTheLetter(page, "pile")).toBe(ON_THE_LETTER);
  await arrived.scrollIntoViewIfNeeded();
  await expect(arrived).toHaveText("terceira");
  await expect.poll(() => isShown(page)).toBe(true);
  await expect.poll(() => pingosInView(page)).toBe(1);
});

/** The visitor writes on a phone, where the computer is further down. */
const writeOnPhone = async (page: Page, text: string) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await showWord(page, "flight");
  await expect.poll(() => offTheLetter(page, "flight")).toBe(ON_THE_LETTER);
  const field = page.getByLabel("Sua ideia");
  await field.fill(text);
  return {
    computer: page.locator(".there"),
    field,
    send: page.getByRole("button", { name: "Levar para o computador" }),
  };
};

/** How many times a sheet left the phone, from now on. */
const countTrips = (page: Page) =>
  page.locator(".phone .paper").evaluate((paper) => {
    const counted = paper as HTMLElement;
    counted.dataset.trips = "0";
    new MutationObserver((changes) => {
      const now = Number(counted.dataset.trips) + changes.length;
      if (counted.dataset.gone !== undefined) {
        counted.dataset.trips = String(now);
      }
    }).observe(counted, { attributeFilter: ["data-gone"] });
  });

test("nothing is shown as sent before the visitor sends it", async ({
  page,
}) => {
  const { computer, field, send } = await writeOnPhone(page, "ainda não");
  await countTrips(page);
  await computer.evaluate((node) => node.scrollIntoView({ block: "end" }));
  await expect.poll(() => offTheLetter(page, "flight", 1)).toBe(ON_THE_LETTER);
  await expect(page.locator("[data-trips]")).toHaveAttribute("data-trips", "0");
  expect(await isShown(page)).toBe(false);

  // Sent from there, it is followed to where it lands.
  await field.scrollIntoViewIfNeeded();
  await send.click();
  await expect.poll(() => isShown(page)).toBe(true);
  await expect.poll(() => offTheLetter(page, "flight", 1)).toBe(ON_THE_LETTER);
  await expect(page.locator("[data-arrived]")).toHaveText("ainda não");
  await expect(page.locator("[data-arrived]")).toBeInViewport();
  await expect(page.locator("[data-trips]")).toHaveAttribute("data-trips", "1");
});

test("whoever leaves after sending is not brought back", async ({ page }) => {
  const { send } = await writeOnPhone(page, "tchau");
  await send.click();
  await page.evaluate(() => scrollTo({ behavior: "instant", top: 0 }));
  await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("a phone that turns has one Pingo on his feet, and one who listens", async ({
  page,
}) => {
  const { send } = await writeOnPhone(page, "gira");
  const session = await page.context().newCDPSession(page);
  const listening = async (target: string, kind: string) => {
    const { result } = await session.send("Runtime.evaluate", {
      expression: target,
    });
    const { listeners } = await session.send("DOMDebugger.getEventListeners", {
      objectId: result.objectId ?? "",
    });
    return listeners.filter(({ type }) => type === kind).length;
  };
  const form = "document.querySelector('[data-write]')";
  const seen = await listening("document", "visibilitychange");
  const side = { height: PHONE.width, width: PHONE.height };
  await send.click();
  // Turned in the middle of the flight, he is on the new layout at once.
  await expect(page.locator("[data-part=courier]:not([hidden])")).toHaveCount(
    1
  );
  for (let turn = 0; turn < 5; turn += 1) {
    // biome-ignore-start lint/performance/noAwaitInLoops: one turn, then back.
    await page.setViewportSize(side);
    await page.setViewportSize(PHONE);
    // biome-ignore-end lint/performance/noAwaitInLoops: one turn, then back.
  }
  await showWord(page, "flight");
  await expect.poll(() => offTheLetter(page, "flight")).toBe(ON_THE_LETTER);
  expect(await listening(form, "carried")).toBe(1);

  const stop = page.getByRole("button", { name: "Parar o movimento" }).last();
  const start = page.getByRole("button", { name: "Ligar o movimento" }).last();
  await stop.click();
  expect(await listening(form, "carried")).toBe(0);
  await start.click();
  await expect(pingo(page)).toBeVisible();
  await stop.click();
  await start.click();
  await expect(pingo(page)).toBeVisible();
  expect(await listening(form, "carried")).toBe(1);
  expect(await listening("document", "visibilitychange")).toBe(seen);
});

test("stopping the motion among the words that come back shows the name", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await open(page);
  const top = () =>
    page
      .locator('[data-scene="name"] .poster')
      .evaluate((poster) =>
        Math.round((poster.getBoundingClientRect().top / innerHeight) * 100)
      );
  for (const part of [0.1, 0.5, 0.9]) {
    // biome-ignore-start lint/performance/noAwaitInLoops: one place, then the next.
    await page.locator("[data-echo]").evaluate((echo, along) => {
      const { height, top: from } = echo.getBoundingClientRect();
      scrollBy(0, from + (height - innerHeight) * along);
    }, part);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(pingo(page)).toBeHidden();
    expect(await top()).toBe(10);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(pingo(page)).toBeVisible();
    expect(await top()).toBe(10);
    // biome-ignore-end lint/performance/noAwaitInLoops: one place, then the next.
  }
});

/** Everything of him that says that he is on his way. */
const expectAtRest = async (page: Page, index: number) => {
  await expect(pingo(page)).not.toHaveAttribute("data-flying");
  await expect
    .poll(() => offTheLetter(page, "flight", index))
    .toBe(ON_THE_LETTER);
};

test("whoever writes while the example flies has him back, and a computer that waits", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await page
    .locator(".there")
    .evaluate((node) => node.scrollIntoView({ block: "end" }));
  await expect(page.locator(".phone .paper[data-gone]")).toBeAttached();
  const field = page.getByLabel("Sua ideia");
  await field.evaluate((node) => node.focus({ preventScroll: true }));
  await page.keyboard.type("minha");
  await expectAtRest(page, 1);
  expect(await isShown(page)).toBe(false);
  await expect(field).toHaveValue("minha");
  // It is no different once the motion stops.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("[data-arrived]")).toBeHidden();
});

test("the sheet that opens becomes the paper, with nothing in between", async ({
  page,
}) => {
  const { send } = await writeOnPhone(page, "sem piscar");
  await page.evaluate(() => {
    const plane = document.querySelector<HTMLElement>("[data-part=courier]");
    const paper = document.querySelector(".screen .paper");
    let hasFlown = false;
    const look = () => {
      hasFlown ||= plane?.hidden === false;
      if (hasFlown && plane?.hidden && paper) {
        const { opacity, translate } = getComputedStyle(paper);
        document.body.dataset.swap = `${opacity} ${translate}`;
      } else {
        requestAnimationFrame(look);
      }
    };
    look();
  });
  await send.click();
  await expect(page.locator("body[data-swap]")).toHaveAttribute(
    "data-swap",
    "1 none"
  );
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true, viewport: PHONE });

  test("whoever writes and leaves is not brought back to the button", async ({
    page,
  }) => {
    await open(page);
    await showWord(page, "flight");
    await expect.poll(() => offTheLetter(page, "flight")).toBe(ON_THE_LETTER);
    await page.getByLabel("Sua ideia").tap();
    await page.keyboard.type("deixa");
    await page.evaluate(() => scrollTo({ behavior: "instant", top: 0 }));
    await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
    expect(await page.evaluate(() => scrollY)).toBe(0);

    // A keyboard that covers the button still makes room for it.
    await page.setViewportSize({ ...PHONE, height: 480 });
    await page.getByLabel("Sua ideia").blur();
    await page
      .locator(".phone")
      .evaluate((phone) =>
        scrollBy(0, phone.getBoundingClientRect().top - innerHeight * 0.65)
      );
    const field = page.getByLabel("Sua ideia");
    await field.evaluate((node) => node.focus({ preventScroll: true }));
    await expect(
      page.getByRole("button", { name: "Levar para o computador" })
    ).toBeInViewport({ ratio: 1 });
  });

  test("he stays in the hand that pulls him, however quick", async ({
    page,
  }) => {
    await open(page);
    await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
    const box = await pingo(page).boundingBox();
    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.6;
    const session = await page.context().newCDPSession(page);
    const touch = (
      type: "touchEnd" | "touchMove" | "touchStart",
      at?: number
    ) =>
      session.send("Input.dispatchTouchEvent", {
        touchPoints: at === undefined ? [] : [{ x: x + at, y }],
        type,
      });
    await touch("touchStart", 0);
    for (let step = 1; step <= 10; step += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: one move after the other.
      await touch("touchMove", step * 19);
    }
    await expect(pingo(page)).toHaveAttribute("data-held");
    await touch("touchEnd");
    await expect(pingo(page)).not.toHaveAttribute("data-held");
    await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
  });
});

test("a turn in the middle of a scroll keeps the scene that was reached", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await showWord(page, "work");
  await expect.poll(() => offTheLetter(page, "work")).toBe(ON_THE_LETTER);
  await page.locator(".folders").evaluate(
    (node) =>
      new Promise((done) => {
        addEventListener("scroll", done, { once: true });
        node.scrollIntoView();
      })
  );
  await page.setViewportSize({ height: PHONE.width, width: PHONE.height });
  await expect(page.locator(".tidying")).toBeInViewport();
});

test("the way to stop is near wherever the visitor is", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  const stop = page.getByRole("button", { name: "Parar o movimento" }).first();
  await showWord(page, "pile");
  await expect(stop).not.toBeInViewport();
  await page.mouse.wheel(0, -80);
  await expect(stop).toBeInViewport({ ratio: 1 });
  await page.mouse.wheel(0, 120);
  await expect(stop).not.toBeInViewport();
  // A key finds it without going anywhere.
  const before = await page.evaluate(() => scrollY);
  await page.getByRole("link", { name: "English" }).first().focus();
  await page.keyboard.press("Tab");
  await expect(stop).toBeFocused();
  await expect(stop).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test("Pingo can be poked with a key, and carried without scrolling the page", async ({
  page,
}) => {
  await open(page);
  await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
  const color = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--drop")
    );
  const before = await color();
  await page.getByRole("button", { name: "Mudar a cor do Pingo" }).focus();
  await page.keyboard.press("Enter");
  expect(await color()).not.toBe(before);
  await page.getByRole("button", { name: "Parar o movimento" }).first().click();
  expect(await color()).toBe(before);
  await page.getByRole("button", { name: "Ligar o movimento" }).first().click();
  await expect(pingo(page)).toBeVisible();

  await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
  const box = await pingo(page).boundingBox();
  const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.6;
  // A button that is let go somewhere else does not leave him in the hand.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 320, y - 80);
  await page.mouse.up();
  await page.mouse.move(x, y);
  await page.mouse.move(x + 9, y + 9, { steps: 3 });
  await expect(pingo(page)).not.toHaveAttribute("data-held");

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 320, y - 80, { steps: 8 });
  expect(await offTheLetter(page, "idea")).not.toBe(ON_THE_LETTER);
  await page.mouse.up();
  await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});
