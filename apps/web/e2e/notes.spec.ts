import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { startNote } from "./computer.ts";
import { seed } from "./people.ts";

const WRITES = "**/api/notes/*";
const BODY = /Note text|Texto da nota/u;
const EDIT = /Edit/u;
const LINE = /^linha \d{3}$/u;
const SAVED = /^(?:Saved|Salvo)$/u;

/** Opens the app in a new window with its opening editor ready. */
const open = async (browser: BrowserContext, path = "/") => {
  const page = await browser.newPage();
  await page.goto(path);
  return page;
};

/** The body of the editor on screen, in either language. */
const bodyOf = (page: Page) => page.getByRole("textbox", { name: BODY });

const saved = (page: Page) => page.getByText(SAVED);

const numbered = (count: number, word: string) =>
  Array.from({ length: count }, (_, index) => `${word} ${index}`);

test("typing keeps its text and caret while other windows save", async ({
  desktop,
  phone,
}) => {
  const app = await phone.newPage();
  await app.clock.install();
  await app.goto("/");
  const computer = await open(desktop);
  await startNote(computer);
  const body = bodyOf(app);
  await body.pressSequentially("começo fim");
  await body.evaluate((node: HTMLTextAreaElement) =>
    node.setSelectionRange(7, 7)
  );

  // Pauses let this note save too, so the screen renders again and again.
  for (const word of ["um ", "dois ", "três "]) {
    // biome-ignore lint/performance/noAwaitInLoops: typing is sequential.
    await app.keyboard.type(word, { delay: 30 });
    await bodyOf(computer).pressSequentially(`outra ${word}`);
    await Promise.all([
      app.waitForResponse(WRITES),
      app.clock.fastForward(1000),
    ]);
  }

  await expect(body).toHaveValue("começo um dois três fim");
  await expect(body).toBeFocused();
  expect(
    await body.evaluate((node: HTMLTextAreaElement) => [
      node.selectionStart,
      node.selectionEnd,
    ])
  ).toEqual([20, 20]);
  await app.getByRole("link", { name: "Notas" }).click();
  await expect(app.getByRole("listitem")).toHaveCount(2);
});

test("both versions of a conflict are kept, and writing goes on in the copy", async ({
  desktop,
  phone,
}) => {
  await seed(phone, ["base"]);
  const [app, computer] = await Promise.all([
    open(phone, "/notes"),
    open(desktop),
  ]);
  for (const page of [app, computer]) {
    // biome-ignore lint/performance/noAwaitInLoops: two short navigations.
    await page.getByRole("link", { name: "base" }).click();
    await page.getByRole("article").getByRole("link", { name: EDIT }).click();
  }
  await computer.route(WRITES, (route) => route.abort());
  const mine = bodyOf(computer);
  await mine.fill("do computador");
  await mine.evaluate((node: HTMLTextAreaElement) => {
    node.setSelectionRange(3, 3);
    node.dataset.first = "";
  });
  // "Salvo" is already on the screen for "base", so it cannot tell when the
  // phone's text arrived. Its own answer can.
  const [answer] = await Promise.all([
    app.waitForResponse(WRITES),
    bodyOf(app).fill("do celular"),
  ]);
  expect(answer.status()).toBe(200);
  await computer.unroute(WRITES);

  await expect(
    computer.getByText("Both versions were kept", { exact: true })
  ).toBeVisible();
  // The same field, with its caret, is now the one of the copy.
  await expect(mine).toBeFocused();
  await expect(mine).toHaveAttribute("data-first", "");
  await computer.keyboard.type("meu ");
  await expect(mine).toHaveValue("do meu computador");
  await expect(saved(computer)).toBeVisible();
  await expect(bodyOf(app)).toHaveValue("do celular");

  await computer.getByRole("button", { name: "See the other version" }).click();
  await expect(computer.getByRole("article")).toContainText("do celular");
  await computer.keyboard.press("Escape");
  await expect(computer.getByRole("listitem")).toHaveCount(2);
  await expect(
    computer.getByRole("link", { name: "do meu computador" })
  ).toBeVisible();
  await expect(computer.getByText("Both versions were kept")).toBeHidden();
});

test("reconnecting recovers missed notes and keeps unsent text", async ({
  desktop,
  phone,
}) => {
  const computer = await desktop.newPage();
  const network: { reachable: boolean } = { reachable: true };
  let drop: (() => Promise<void>) | undefined;
  await computer.routeWebSocket("**/api/live?*", (socket) => {
    if (network.reachable) {
      const server = socket.connectToServer();
      drop = async () => {
        await server.close();
        await socket.close();
      };
    } else {
      socket.close();
    }
  });
  await computer.goto("/");
  await expect(computer.getByText("Your notes show up here")).toBeVisible();

  network.reachable = false;
  await drop?.();
  await expect(computer.getByText("Reconnecting…")).toBeVisible();
  await computer.route(WRITES, (route) => route.abort());
  await (await startNote(computer)).pressSequentially("ainda aqui");
  await seed(phone, ["escrita durante a queda"]);
  await expect(computer.getByText("Reconnecting…")).toBeVisible();

  network.reachable = true;
  await expect(
    computer.getByRole("link", { name: "escrita durante a queda" })
  ).toBeVisible({ timeout: 15_000 });
  await expect(bodyOf(computer)).toHaveValue("ainda aqui");
  await computer.unroute(WRITES);
  await expect(saved(computer)).toBeVisible({ timeout: 15_000 });
});

test("an update does not move the text being read", async ({
  desktop,
  phone,
}) => {
  // Long enough to be drawn in parts.
  await seed(phone, [numbered(2000, "linha").join("\n")]);
  const [app, computer] = await Promise.all([
    open(phone, "/notes"),
    open(desktop),
  ]);
  await computer.getByRole("link", { name: "linha 0" }).click();
  const text = computer.getByRole("article").getByText("linha 0 linha 1");
  await expect(text).toBeVisible();
  const scroller = computer.locator("[data-scroller]");
  /**
   * Nothing while the browser did not draw the part of the text there yet. It
   * then names the start of that part, which is not where it was asked.
   */
  const lineAtTop = () =>
    scroller.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const top = box.top + 40;
      const found = document.caretRangeFromPoint(box.left + 60, top);
      if (!(found?.startContainer instanceof Text)) {
        return "";
      }
      const { data } = found.startContainer;
      const start = data.lastIndexOf("\n", found.startOffset - 1) + 1;
      const line = document.createRange();
      line.setStart(found.startContainer, start);
      line.setEnd(found.startContainer, data.indexOf("\n", start));
      const { bottom, top: above } = line.getBoundingClientRect();
      // The space between two lines belongs to one of them.
      return Math.abs((above + bottom) / 2 - top) < 30 ? line.toString() : "";
    });
  const topLine = async () => {
    let line = "";
    await expect
      .poll(async () => {
        line = await lineAtTop();
        return line;
      })
      .toMatch(LINE);
    return line;
  };
  await scroller.evaluate((node) => {
    node.scrollTop = 20_000;
  });
  // What was only guessed about the lines above is known once they are drawn.
  await expect(text).not.toBeInViewport();
  const reading = await topLine();

  await app.getByRole("link", { name: "linha 0" }).click();
  await app.getByRole("link", { name: "Editar" }).click();
  await bodyOf(app).evaluate((node: HTMLTextAreaElement) => {
    node.setRangeText("antes\nde\ntudo\n", 0, 0);
    node.dispatchEvent(new Event("input"));
  });
  await expect(computer.getByRole("article")).toContainText("antes");

  expect(await topLine()).toBe(reading);
});

test("an arriving note does not move a scrolled grid", async ({
  desktop,
  phone,
}) => {
  await seed(phone, numbered(60, "nota"));
  const computer = await open(desktop);
  const row = computer.getByRole("link", { exact: true, name: "nota 5" });
  await computer.getByRole("link", { name: "nota 59" }).press("End");
  await expect(computer.getByRole("link", { name: "nota 0" })).toBeFocused();
  await expect(row).toBeInViewport();
  const before = await row.boundingBox();
  const fades = computer.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener("transitionrun", ({ target }) => {
          if (target instanceof HTMLButtonElement) {
            resolve(target.textContent);
          }
        });
      })
  );

  await seed(phone, ["recém-chegada"]);

  const counter = computer.getByRole("button", { name: "1 new note" });
  await expect(counter).toBeVisible();
  expect(await fades).toBe("1 new note");
  expect(await row.boundingBox()).toEqual(before);
  await counter.click();
  await expect(
    computer.getByRole("link", { name: "recém-chegada" })
  ).toBeInViewport();
  await expect(counter).toBeHidden();
});

test("the phone's list returns to the same place after reading", async ({
  phone,
}) => {
  await seed(phone, numbered(30, "nota"));
  const app = await open(phone);
  await app.getByRole("link", { name: "Notas" }).tap();
  const row = app.getByRole("link", { name: "nota 8" });
  await row.scrollIntoViewIfNeeded();
  const before = await row.boundingBox();

  await row.tap();
  await expect(app.getByRole("article").getByText("nota 8")).toBeVisible();
  await expect(row).toBeHidden();
  await app.getByRole("link", { name: "Voltar às notas" }).tap();

  await expect(row).toBeVisible();
  // The list slides back, and stops exactly where it was.
  await expect.poll(() => row.boundingBox()).toEqual(before);
  await row.tap();
  await app.goBack();
  await expect.poll(() => row.boundingBox()).toEqual(before);

  await app.getByRole("link", { name: "Voltar ao texto" }).tap();
  await expect(bodyOf(app)).toBeFocused();
});

test("when copying fails the app says so and selects the text", async ({
  desktop,
  phone,
}) => {
  await seed(phone, ["copie\n  à mão"]);
  await desktop.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
  });
  const computer = await open(desktop);
  const row = computer.getByRole("listitem").filter({ hasText: "copie" });
  await row.hover();

  await row.getByRole("button", { name: "Copy text" }).click();

  await expect(computer.getByRole("alert")).toContainText(
    "did not let Pingo copy"
  );
  const selection = () =>
    computer.evaluate(() => document.getSelection()?.toString());
  await expect.poll(selection).toBe("copie\n  à mão");
  await computer.getByRole("article").getByText("Today,").last().click();
  await computer
    .getByRole("article")
    .getByRole("button", { name: "Copy text" })
    .click();
  await expect.poll(selection).toBe("copie\n  à mão");
});

test("a title is enough for a note and clearing it keeps the note", async ({
  desktop,
  phone,
}) => {
  const [app, computer] = await Promise.all([open(phone), open(desktop)]);
  await expect(computer.getByText("Your notes show up here")).toBeVisible();
  const title = app.getByRole("textbox", { name: "Título opcional" });
  await title.fill("Só o título");
  await expect(
    computer.getByRole("link", { name: "Só o título" })
  ).toBeVisible();

  await title.fill("");
  await bodyOf(app).fill("");
  await expect(
    computer.getByRole("link", { name: "Empty note" })
  ).toBeVisible();
  await expect(computer.getByRole("listitem")).toHaveCount(1);
});
