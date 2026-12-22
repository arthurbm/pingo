import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";

const WRITES = "**/api/notes/*";
const BODY = /Note text|Texto da nota/u;
const EDIT = /Edit/u;
const LINE = /^linha \d\d$/u;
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

/** Saves one note per text straight through the contract, in order. */
const seed = async (browser: BrowserContext, texts: readonly string[]) => {
  // A write must come from the app, and a request from a test has no page.
  const headers = { origin: test.info().project.use.baseURL ?? "" };
  for (const body of texts) {
    // biome-ignore lint/performance/noAwaitInLoops: the order of the notes matters.
    const response = await browser.request.put(
      `/api/notes/${crypto.randomUUID()}`,
      {
        data: {
          baseRevision: 0,
          body,
          operationId: crypto.randomUUID(),
          title: "",
        },
        headers,
      }
    );
    expect(response.ok()).toBe(true);
  }
};

const numbered = (count: number, word: string) =>
  Array.from({ length: count }, (_, index) => `${word} ${index}`);

test("a note written on the phone is read and copied on the computer", async ({
  desktop,
  phone,
}) => {
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  const computer = await desktop.newPage();
  await computer.goto("/");
  await expect(computer.getByText("No notes yet")).toBeVisible();

  const app = await phone.newPage();
  await app.goto("/");
  const body = app.getByRole("textbox", { name: "Texto da nota" });
  await expect(body).toBeFocused();
  await app.keyboard.type("Revisar:  o fluxo");

  const row = computer.getByRole("link", { name: "Revisar: o fluxo" });
  await expect(row).toBeVisible();

  await app.keyboard.type("\n\n\t#123 @você ");
  await app.getByRole("textbox", { name: "Título opcional" }).fill("Captura");
  await expect(app.getByText("Salvo", { exact: true })).toBeVisible();

  await computer.getByRole("link", { name: "Captura" }).click();
  await expect(
    computer.getByRole("heading", { name: "Captura" })
  ).toBeVisible();
  await computer
    .getByRole("article")
    .getByRole("button", { name: "Copy text" })
    .click();
  await expect(computer.getByText("Text copied")).toBeVisible();
  expect(await computer.evaluate(() => navigator.clipboard.readText())).toBe(
    "Revisar:  o fluxo\n\n\t#123 @você "
  );
});

test("typing keeps its text and caret while other windows save", async ({
  desktop,
  phone,
}) => {
  const [app, computer] = await Promise.all([open(phone), open(desktop)]);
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
    await app.waitForTimeout(900);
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

test("continuous typing is saved at least every five seconds", async ({
  desktop,
  phone,
}) => {
  const [app, computer] = await Promise.all([open(phone), open(desktop)]);
  const started = Date.now();
  const typing = bodyOf(app).pressSequentially("ditado ".repeat(10), {
    delay: 100,
  });

  await expect(computer.getByRole("link", { name: "ditado" })).toBeVisible({
    timeout: 6500,
  });

  // Nobody stopped typing yet: only the five-second limit can have sent it.
  expect(Date.now() - started).toBeLessThan(6900);
  await expect(bodyOf(app)).not.toHaveValue("ditado ".repeat(10));
  await typing;
});

test("a lost answer creates no second note", async ({ desktop, phone }) => {
  const [app, computer] = await Promise.all([open(phone), open(desktop)]);
  let lost = 0;
  await app.route(WRITES, async (route) => {
    if (lost < 2) {
      lost += 1;
      await route.fetch();
      await route.abort();
      return;
    }
    await route.continue();
  });

  await bodyOf(app).pressSequentially("uma vez só");
  await expect(app.getByText("Ainda não salvo.")).toBeVisible();
  await bodyOf(app).pressSequentially(", com mais texto");

  await expect(saved(app)).toBeVisible();
  await expect(
    computer.getByRole("link", { name: "uma vez só, com mais texto" })
  ).toBeVisible();
  await expect(computer.getByRole("listitem")).toHaveCount(1);
});

test("an edit from an old revision is refused and its text is kept", async ({
  desktop,
  phone,
}) => {
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed(phone, ["base"]);
  const [app, computer] = await Promise.all([
    open(phone, "/notes"),
    open(desktop),
  ]);
  for (const page of [app, computer]) {
    // biome-ignore lint/performance/noAwaitInLoops: two short navigations.
    await page.getByRole("link", { name: "base" }).click();
    await page.getByRole("link", { name: EDIT }).click();
  }
  await computer.route(WRITES, (route) => route.abort());
  await bodyOf(computer).fill("do computador");
  await bodyOf(app).fill("do celular");
  await expect(saved(app)).toBeVisible();
  await computer.unroute(WRITES);

  await expect(
    computer.getByText("This note changed on another device.")
  ).toBeVisible();
  await expect(bodyOf(computer)).toHaveValue("do computador");
  await bodyOf(computer).pressSequentially(" ainda");
  await computer.getByRole("button", { name: "Copy my text" }).click();
  await expect(computer.getByText("Text copied")).toBeVisible();
  expect(await computer.evaluate(() => navigator.clipboard.readText())).toBe(
    "do computador ainda"
  );
  await expect(bodyOf(app)).toHaveValue("do celular");

  await computer.getByRole("button", { name: "Discard mine" }).click();
  await expect(bodyOf(computer)).toHaveValue("do celular");
  await bodyOf(computer).fill("de novo");
  await expect(bodyOf(app)).toHaveValue("de novo");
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
  await expect(computer.getByText("No notes yet")).toBeVisible();

  network.reachable = false;
  await drop?.();
  await expect(computer.getByText("Reconnecting…")).toBeVisible();
  await computer.route(WRITES, (route) => route.abort());
  await bodyOf(computer).pressSequentially("ainda aqui");
  await seed(phone, ["escrita durante a queda"]);
  await expect(
    computer.getByRole("link", { name: "escrita durante a queda" })
  ).toBeHidden();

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
  await seed(phone, [numbered(120, "linha").join("\n")]);
  const [app, computer] = await Promise.all([
    open(phone, "/notes"),
    open(desktop),
  ]);
  await computer.getByRole("link", { name: "linha 0" }).click();
  const text = computer.getByRole("article").getByText("linha 60");
  await expect(text).toBeVisible();
  const scroller = computer.locator("[data-scroller]");
  const topLine = () =>
    scroller.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const range = document.caretRangeFromPoint(box.left + 60, box.top + 40);
      const data = range?.startContainer.textContent ?? "";
      const start = data.lastIndexOf("\n", (range?.startOffset ?? 0) - 1) + 1;
      return data.slice(start, data.indexOf("\n", start));
    });
  await scroller.evaluate((node) => {
    node.scrollTop = 1500;
  });
  const reading = await topLine();
  expect(reading).toMatch(LINE);

  await app.getByRole("link", { name: "linha 0" }).click();
  await app.getByRole("link", { name: "Editar" }).click();
  await bodyOf(app).evaluate((node: HTMLTextAreaElement) => {
    node.setRangeText("antes\nde\ntudo\n", 0, 0);
    node.dispatchEvent(new Event("input"));
  });
  await expect(computer.getByRole("article")).toContainText("antes");

  expect(await topLine()).toBe(reading);
});

test("an arriving note does not move a scrolled list", async ({
  desktop,
  phone,
}) => {
  await seed(phone, numbered(20, "nota"));
  const computer = await open(desktop);
  const row = computer.getByRole("link", { exact: false, name: "nota 5" });
  await row.scrollIntoViewIfNeeded();
  await expect(row).toBeInViewport();
  const before = await row.boundingBox();

  await seed(phone, ["recém-chegada"]);

  const counter = computer.getByRole("button", { name: "1 new note" });
  await expect(counter).toBeVisible();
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
  expect(await row.boundingBox()).toEqual(before);
  await row.tap();
  await app.goBack();
  expect(await row.boundingBox()).toEqual(before);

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
  await computer.getByRole("heading", { name: "Notes" }).click();
  await computer
    .getByRole("article")
    .getByRole("button", { name: "Copy text" })
    .click();
  await expect.poll(selection).toBe("copie\n  à mão");
});

test("blank text creates nothing, a title is enough and clearing keeps the note", async ({
  desktop,
  phone,
}) => {
  const [app, computer] = await Promise.all([open(phone), open(desktop)]);
  await expect(computer.getByText("No notes yet")).toBeVisible();
  await bodyOf(app).fill(" \n\t ");
  await app.waitForTimeout(1500);
  await expect(computer.getByText("No notes yet")).toBeVisible();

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
