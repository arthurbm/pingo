import type { Page } from "@playwright/test";
import { openBoth } from "./at-work.ts";
import { expect, test } from "./browsers.ts";
import { pick, pickHere, rowOf } from "./card.ts";
import { backToNotes, gridOf, startNote } from "./computer.ts";
import { seed } from "./people.ts";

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

test("a label goes on a text while it is dictated, and finds it later", async ({
  desktop,
  phone,
}) => {
  const page = await phone.newPage();
  await page.goto("/");
  const body = await startNote(page);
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
  await backToNotes(page);
  await startNote(page);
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
  await (await startNote(app)).fill("só minha");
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
