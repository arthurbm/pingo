import type { Locator, Page } from "@playwright/test";
import { openBoth } from "./at-work.ts";
import { expect, test } from "./browsers.ts";
import { pick, pickHere, rowOf } from "./card.ts";
import { gridOf, startNote } from "./computer.ts";
import { seed } from "./people.ts";

const TEXT = { name: "Texto da nota" };

/** Adds a **Label** in the open sheet. */
const add = async (page: Page, name: string, field: string) => {
  await expect(page.getByRole("textbox", { name: field })).toBeFocused();
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { exact: true, name, pressed: true })
  ).toBeVisible();
};
const FIELD = "Buscar ou criar etiqueta";

/** The pinned **Notes** by the first words of each, as they are on screen. */
const pinsOf = (page: Page) =>
  page.locator("[data-sortable-item] a").evaluateAll((links) =>
    links
      .map((link) => ({
        box: link.getBoundingClientRect(),
        name: link.getAttribute("aria-label") ?? link.firstChild?.textContent,
      }))
      // By place and not by element, because both have to agree.
      .sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
      .map(({ name }) => name)
  );
const middleOf = async (target: Locator) => {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error("Not on screen");
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test("a label goes on a text while it is dictated, and finds it later", async ({
  desktop,
  phone,
}) => {
  const page = await phone.newPage();
  await page.goto("/");
  const body = page.getByRole("textbox", TEXT);
  await expect(body).toBeFocused();
  await body.fill("revise este texto sem mudar o tom");
  await body.evaluate((field: HTMLTextAreaElement) =>
    field.setSelectionRange(17, 17)
  );
  await page.getByRole("button", { exact: true, name: "Etiquetas" }).tap();
  await add(page, "Prompt", FIELD);
  // What a slow dictation still hands over goes on in the text.
  await page.keyboard.press("Escape");
  await page.keyboard.type(", já");
  await expect(body).toBeFocused();
  await expect(body).toHaveValue("revise este texto, já sem mudar o tom");
  await expect(
    page.getByRole("button", { name: "Etiquetas: Prompt" })
  ).toBeVisible();

  // The next note starts without it.
  await page.getByRole("button", { name: "Nova nota" }).tap();
  await expect(
    page.getByRole("button", { exact: true, name: "Etiquetas" })
  ).toBeVisible();
  await expect(body).toBeFocused();
  await page.keyboard.type("comprar pão");

  const computer = await desktop.newPage();
  await computer.goto("/");
  const cards = gridOf(computer).getByRole("listitem");
  await expect(cards).toHaveCount(2);
  await computer.getByRole("button", { exact: true, name: "Labels" }).click();
  await computer.getByRole("button", { exact: true, name: "Prompt" }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("revise este texto");
  await computer.getByRole("button", { name: "Show everything" }).click();
  await expect(cards).toHaveCount(2);
  await computer.keyboard.press("Control+k");
  await computer.keyboard.type("prompt");
  await expect(computer.getByRole("option")).toHaveCount(1);
  await expect(computer.getByRole("option")).toContainText("revise este");
});

test("a note leaves for the archive from anywhere, and is still found", async ({
  desktop,
  phone,
}) => {
  await seed(phone, ["primeira", "segunda", "terceira"]);
  const page = await phone.newPage();
  await page.goto("/notes");
  await pick(page, "segunda", "Arquivar");
  await expect(rowOf(page, "segunda")).toBeHidden();
  await page.getByRole("button", { name: "Desfazer" }).tap();
  await expect(rowOf(page, "segunda")).toBeVisible();
  await page.getByRole("link", { name: "segunda" }).tap();
  await pickHere(page, "Arquivar");
  await expect(page).toHaveURL("/notes");
  await expect(page.getByRole("listitem")).toHaveCount(2);

  // From a card, with the cursor going on to the next one.
  const computer = await desktop.newPage();
  await computer.goto("/");
  await expect(gridOf(computer).getByRole("listitem")).toHaveCount(2);
  const card = (name: string) =>
    gridOf(computer).getByRole("link", { exact: true, name });
  await card("terceira").focus();
  await computer.keyboard.press("Tab");
  await computer.keyboard.press("Enter");
  await expect(card("terceira")).toBeHidden();
  await expect(card("primeira")).toBeFocused();
  await computer.keyboard.press("Control+k");
  await computer.keyboard.type("terceira");
  await expect(computer.getByRole("option")).toContainText("In the archive");
  await computer.keyboard.press("Escape");

  await page.goto("/");
  await page.getByRole("button", { name: "Pingo, menu" }).tap();
  await page.getByRole("menuitem", { name: "Arquivo" }).tap();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("link", { name: "terceira" }).tap();
  await page.getByRole("link", { name: "Voltar ao arquivo" }).tap();
  // Throwing one away leads back to the same place as closing it.
  await page.getByRole("link", { name: "segunda" }).tap();
  await pickHere(page, "Mover para a Lixeira");
  await expect(page).toHaveURL("/archive");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Tirar do arquivo: terceira" }).tap();
  await expect(page.getByRole("listitem")).toHaveCount(0);
  // Somebody has the cursor on that grid, so nothing moves by itself there.
  await computer.getByRole("button", { name: "1 new note" }).click();
  await expect(card("terceira")).toBeVisible();
});

test("pins are put in order by mouse, keyboard and finger, the same on both", async ({
  desktop,
  phone,
}) => {
  const others = Array.from({ length: 40 }, (_, index) => `outra ${index}`);
  await seed(desktop, [...others, "um", "dois", "três", "quatro", "cinco"]);
  const page = await desktop.newPage();
  await page.goto("/");
  for (const name of ["quatro", "três", "dois", "um"]) {
    // biome-ignore lint/performance/noAwaitInLoops: each goes on top.
    await pick(page, name, "Pin");
  }
  await expect
    .poll(() => pinsOf(page))
    .toEqual(["um", "dois", "três", "quatro"]);
  const app = await phone.newPage();
  await app.goto("/notes");
  await expect
    .poll(() => pinsOf(app))
    .toEqual(["um", "dois", "três", "quatro"]);

  // The card follows the mouse, down to the second row.
  const grip = (name: string) =>
    page.getByRole("button", { name: `Move: ${name}` });
  await rowOf(page, "um").hover();
  const from = await middleOf(grip("um"));
  const start = await middleOf(rowOf(page, "um"));
  const below = await middleOf(rowOf(page, "quatro"));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 30, { steps: 3 });
  const moved = await middleOf(rowOf(page, "um"));
  expect(moved.x - start.x).toBeCloseTo(40, 0);
  expect(moved.y - start.y).toBeCloseTo(30, 0);
  await page.mouse.move(below.x + 80, below.y, { steps: 6 });
  await page.mouse.up();
  await expect
    .poll(() => pinsOf(page))
    .toEqual(["dois", "três", "quatro", "um"]);

  // The keyboard says each step, and keeps the cursor on what it moved.
  await grip("um").focus();
  await page.keyboard.press("Enter");
  const said = page.getByRole("status").filter({ hasText: "of 4" });
  await expect(said).toContainText("um, 4 of 4.");
  await page.keyboard.press("ArrowUp");
  await expect(said).toHaveText("1 of 4");
  await page.keyboard.press("Enter");
  await expect(said).toHaveText("um is now 1 of 4.");
  await expect(grip("um")).toBeFocused();
  await expect
    .poll(() => pinsOf(page))
    .toEqual(["um", "dois", "três", "quatro"]);

  // From the last card, where no pinned one is drawn, a key leads to the first.
  await page.keyboard.press("End");
  await expect(
    gridOf(page).getByRole("link", { name: "outra 0" })
  ).toBeFocused();
  await page.keyboard.press("Home");
  await expect(
    gridOf(page).getByRole("link", { exact: true, name: "um" })
  ).toBeFocused();

  // A finger on the grip moves the row, and elsewhere scrolls as always.
  await expect
    .poll(() => pinsOf(app))
    .toEqual(["um", "dois", "três", "quatro"]);
  const devtools = await phone.newCDPSession(app);
  const touch = (type: string, at?: { x: number; y: number }) =>
    devtools.send("Input.dispatchTouchEvent", {
      touchPoints: at ? [at] : [],
      type: type as "touchStart",
    });
  const finger = await middleOf(
    app.getByRole("button", { name: "Mudar de lugar: um" })
  );
  const third = await middleOf(rowOf(app, "três"));
  await touch("touchStart", finger);
  await touch("touchMove", { x: finger.x, y: finger.y + 20 });
  await touch("touchMove", { x: finger.x, y: third.y + 10 });
  await touch("touchEnd");
  await expect
    .poll(() => pinsOf(app))
    .toEqual(["dois", "três", "um", "quatro"]);
  await expect
    .poll(() => pinsOf(page))
    .toEqual(["dois", "três", "um", "quatro"]);
});

test("a work browser archives and labels what it sees, and learns of nothing else", async ({
  openBrowser,
}) => {
  test.setTimeout(60_000);
  const { app, work } = await openBoth(openBrowser);
  const heard: string[] = [];
  work.on("websocket", (socket) =>
    socket.on("framereceived", ({ payload }) => heard.push(String(payload)))
  );
  work.on("response", async (response) => {
    if (response.url().includes("/api/")) {
      heard.push(await response.text().catch(() => ""));
    }
  });
  await work.reload();

  // A private note has a label that work must not hear of.
  await app.getByRole("textbox", TEXT).fill("só minha");
  await app.getByRole("button", { exact: true, name: "Etiquetas" }).tap();
  await add(app, "segredo do chefe", FIELD);
  await app.getByRole("button", { name: "Concluir" }).tap();
  await expect(app.getByText("Salvo", { exact: true })).toBeVisible();

  await startNote(work);
  await work.keyboard.type("ata de hoje");
  await expect(work.getByText("Salvo", { exact: true })).toBeVisible();
  await work.getByRole("button", { exact: true, name: "Etiquetas" }).click();
  await expect(
    work.getByText("Escreva um nome para criar a primeira.")
  ).toBeVisible();
  await work.keyboard.type("SEGREDO");
  // As with a name that nobody ever used.
  await expect(
    work.getByRole("button", { name: "Criar “SEGREDO”" })
  ).toBeVisible();
  await work.keyboard.type(" DO CHEFE");
  await work.keyboard.press("Enter");
  await expect(
    work.getByRole("button", { name: "SEGREDO DO CHEFE", pressed: true })
  ).toBeVisible();
  await work.keyboard.press("Escape");
  await work.getByRole("link", { name: "Concluir" }).click();

  const card = gridOf(work).getByRole("listitem");
  await expect(card).toContainText("SEGREDO DO CHEFE");
  await card.hover();
  await card.getByRole("button", { name: "Mais ações" }).click();
  await expect(work.getByRole("menuitem", { name: "Fixar" })).toHaveCount(0);
  await work.getByRole("menuitem", { name: "Arquivar" }).click();
  await expect(card).toHaveCount(0);
  await work.getByRole("button", { name: "Desfazer" }).click();
  await expect(card).toHaveCount(1);
  await card.hover();
  await card.getByRole("button", { exact: true, name: "Arquivar" }).click();
  await expect(card).toHaveCount(0);
  await work.keyboard.press("Control+k");
  await work.keyboard.type("segredo");
  await expect(work.getByRole("option")).toHaveCount(1);

  await expect.poll(() => heard.join("")).toContain("SEGREDO DO CHEFE");
  expect(heard.join("")).not.toContain("segredo do chefe");
  expect(heard.join("")).not.toContain("só minha");
});
