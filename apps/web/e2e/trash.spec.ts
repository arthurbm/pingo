import type { BrowserContext } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { pick, pickHere, rowOf } from "./card.ts";
import { backToNotes, gridOf, startNote } from "./computer.ts";
import { seed } from "./people.ts";
import { atRest } from "./sheet.ts";

const DELETE = "Mover para a Lixeira";

const open = async (browser: BrowserContext, path: string) => {
  const page = await browser.newPage();
  await page.goto(path);
  return page;
};

test("a phone throws notes away from the grid and from reading, and undoes it", async ({
  phone,
}) => {
  await seed(phone, ["primeira", "segunda", "terceira"]);
  const page = await open(phone, "/notes");
  await pick(page, "segunda", DELETE);
  await expect(rowOf(page, "segunda")).toBeHidden();
  await page.getByRole("button", { name: "Desfazer" }).tap();
  await expect(rowOf(page, "segunda")).toBeVisible();
  await expect(page.getByText("Nota de volta ao lugar")).toBeVisible();

  await page.getByRole("link", { name: "segunda" }).tap();
  await pickHere(page, DELETE);
  await expect(page).toHaveURL("/notes");
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole("listitem")).toHaveCount(2);
});

test("the next note is a new one after the last was thrown away", async ({
  phone,
}) => {
  const page = await open(phone, "/");
  await (await startNote(page)).fill("engano");
  await backToNotes(page);
  await pick(page, "engano", DELETE);
  await expect(rowOf(page, "engano")).toBeHidden();

  const body = await startNote(page);
  await expect(body).toHaveValue("");
  await body.fill("agora sim");
  await expect(page.getByText("Salvo", { exact: true })).toBeVisible();
  await page.goto("/trash");
  await expect(page.getByRole("link", { name: "engano" })).toBeVisible();
});

test("a computer throws a card away and undoes it by keyboard", async ({
  desktop,
}) => {
  await seed(desktop, ["one", "two", "three"]);
  const page = await open(desktop, "/");
  const card = (name: string) => gridOf(page).getByRole("link", { name });
  await card("two").focus();
  await rowOf(page, "two")
    .getByRole("button", { name: "More actions" })
    .focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Edit" })).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(card("two")).toBeHidden();
  // The cursor is on the card that took its place.
  await expect(card("one")).toBeFocused();

  await page.keyboard.press("Control+z");
  await expect(card("two")).toBeFocused();
  await expect(page.getByRole("listitem")).toHaveCount(3);
});

test("Trash says when, restores, and erases only after asking", async ({
  desktop,
  phone,
}) => {
  await seed(phone, ["um", "dois", "três"]);
  const page = await open(phone, "/notes");
  for (const text of ["um", "dois", "três"]) {
    await pick(page, text, DELETE);
    // The cursor goes to the next card, which would close a menu opened by then.
    await expect(rowOf(page, text)).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Pingo, menu" }).tap();
  await page.getByRole("menuitem", { name: "Lixeira" }).tap();
  await expect(page.getByText("Será apagada em")).toHaveCount(3);
  const computer = await open(desktop, "/trash");
  await expect(computer.getByText("Will be erased on")).toHaveCount(3);

  await page.getByRole("button", { name: "Restaurar: um" }).tap();
  await expect(
    computer.getByRole("button", { name: "Restore: um" })
  ).toBeHidden();

  const sheet = page.getByRole("alertdialog");
  await page.getByRole("button", { name: "Apagar de vez: dois" }).tap();
  await expect(sheet).toContainText("dois");
  await expect(sheet.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("listitem")).toHaveCount(2);

  await page.getByRole("button", { name: "Apagar de vez: dois" }).tap();
  await (await atRest(sheet)).getByRole("button", { name: "Apagar" }).tap();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Esvaziar Lixeira" }).tap();
  await (await atRest(sheet)).getByRole("button", { name: "Apagar" }).tap();
  await expect(page.getByText("A Lixeira está vazia")).toBeVisible();
  await expect(computer.getByText("Trash is empty")).toBeVisible();
  await computer.goto("/");
  await expect(gridOf(computer).getByRole("listitem")).toHaveCount(1);
});
