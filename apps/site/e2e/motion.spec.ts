import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

/**
 * What must stay true while the page moves. How the movement looks is judged by
 * watching recordings, and not here.
 */
const PHONE = { height: 844, width: 390 };
const DESKTOP = { height: 900, width: 1440 };
const PINGO = /^(?:Cutucar o Pingo|Poke Pingo)$/u;
const ON_THE_LETTER = "on the letter";
const SWITCH = /movimento/u;

/** Opens the page and waits until Pingo is the one that moves. */
const open = async (page: Page, address = "/pt/") => {
  await page.goto(address);
  await expect(
    page.getByRole("button", { name: "Cutucar o Pingo" })
  ).toBeAttached();
  await expect(pingo(page)).toBeVisible();
};

const pingo = (page: Page) => page.getByRole("button", { name: PINGO });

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
      const him = document.querySelector("[data-stage] button");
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
  await pingo(page).focus();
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
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 320, y - 80, { steps: 8 });
  expect(await offTheLetter(page, "idea")).not.toBe(ON_THE_LETTER);
  await page.mouse.up();
  await expect.poll(() => offTheLetter(page, "idea")).toBe(ON_THE_LETTER);
  expect(await page.evaluate(() => scrollY)).toBe(0);
});
