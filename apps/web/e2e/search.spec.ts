import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { gridOf, startNote } from "./computer.ts";
import { atOnce } from "./keys.ts";
import { seed } from "./people.ts";

const LONG = `${"palavra comum ".repeat(800)}o Trem das onze ${"depois disso ".repeat(200)}`;

const dialogOf = (page: Page) =>
  page.getByRole("dialog", { name: "Search notes" });
const fieldOf = (page: Page) =>
  page.getByRole("combobox", { name: "Search notes" });
const results = (page: Page) => page.getByRole("option");
const highlighted = (page: Page) =>
  page.getByRole("option", { selected: true });
const clipboard = (page: Page) =>
  page.evaluate(() => navigator.clipboard.readText());

/** The computer with these notes, the last one newest, and a known clipboard. */
const open = async (desktop: BrowserContext, texts: readonly string[]) => {
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed(desktop, texts);
  const page = await desktop.newPage();
  await page.goto("/");
  await expect(page.getByRole("listitem")).toHaveCount(texts.length);
  await page.evaluate(() => navigator.clipboard.writeText("de antes"));
  return page;
};

test("the keyboard finds a half-remembered text and copies it exactly", async ({
  desktop,
}) => {
  const original = "Reunião:\n\n  levar  o CAFÉ\t#123 ";
  const page = await open(desktop, [
    original,
    LONG,
    "vaga de C# sênior",
    "curso de C++",
    "issue #1234",
    "seis",
    "sete",
    "oito",
  ]);
  const body = await startNote(page);
  await body.fill("um rascunho aberto");
  await body.evaluate((node: HTMLTextAreaElement) =>
    node.setSelectionRange(3, 11)
  );
  // Saved, it is a note like the others, and the newest.
  await expect(page.getByText("9 notes")).toBeVisible();

  await page.keyboard.press("Control+k");
  const field = fieldOf(page);
  await expect(field).toBeFocused();
  await expect(results(page)).toHaveCount(6);
  await expect(highlighted(page)).toContainText("um rascunho aberto");

  await field.fill("trem DAS on");
  await expect(results(page)).toHaveCount(1);
  await expect(highlighted(page).locator("mark")).toHaveText("Trem das on");
  await expect(highlighted(page).locator("mark")).toBeInViewport();
  await field.fill("nada disso");
  await expect(results(page)).toHaveCount(0);
  await expect(dialogOf(page).getByRole("status")).toHaveText(
    "Nothing with “nada disso”"
  );

  // A phone keyboard composes each word: it searches already, and the Enter
  // that ends the composition chooses nothing.
  await field.fill("");
  const ime = await desktop.newCDPSession(page);
  await ime.send("Input.imeSetComposition", {
    selectionEnd: 4,
    selectionStart: 4,
    text: "#123",
  });
  await expect(results(page)).toHaveCount(2);
  await ime.send("Input.dispatchKeyEvent", {
    code: "Enter",
    key: "Enter",
    type: "rawKeyDown",
    windowsVirtualKeyCode: 229,
  });
  await ime.send("Input.insertText", { text: "#123" });
  await expect(field).toHaveValue("#123");
  await expect(dialogOf(page)).toBeVisible();
  expect(await clipboard(page)).toBe("de antes");

  await page.keyboard.press("ArrowDown");
  await expect(highlighted(page)).toContainText("Reunião: levar o CAFÉ #123");
  await page.keyboard.press("ArrowDown");
  await expect(highlighted(page)).toContainText("issue #1234");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");

  await expect(dialogOf(page)).toBeHidden();
  await expect(page.getByText("Text copied")).toBeVisible();
  expect(await clipboard(page)).toBe(original);
  await expect(body).toBeFocused();
  expect(
    await body.evaluate((node: HTMLTextAreaElement) => [
      node.selectionStart,
      node.selectionEnd,
    ])
  ).toEqual([3, 11]);

  // Each search starts empty, and only the keyboard writes in its field: an app
  // that puts text back reverses what some Android keyboards type.
  await page.keyboard.press("Control+k");
  await page.keyboard.type("seis");
  await expect(results(page)).toHaveCount(1);
  await field.evaluate(async (node: HTMLInputElement) => {
    node.value = "seis e";
    node.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  await expect(field).toHaveValue("seis e");
  await page.keyboard.press("Escape");
  // Space in it is a letter, and Escape only closes.
  await page.keyboard.press("Control+k");
  await expect(field).toHaveValue("");
  await expect(results(page)).toHaveCount(6);
  await page.keyboard.press("Space");
  await expect(field).toHaveValue(" ");
  await page.keyboard.press("Escape");
  await expect(dialogOf(page)).toBeHidden();
  await expect(body).toBeFocused();
  await expect(body).toHaveValue("um rascunho aberto");
  expect(await clipboard(page)).toBe(original);
});

test("a misspelled word leads to its note, below what matches exactly", async ({
  desktop,
}) => {
  const page = await open(desktop, [
    "a escala da semana",
    "A Escola\n fecha às 18h",
    "vaga de C# sênior",
    "vaga de C++",
  ]);
  const similar = (name: string) =>
    page.getByRole("group", { name }).getByRole("option");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("esocla");
  await expect(
    similar("Nothing with “esocla”. With similar words:")
  ).toHaveCount(1);
  await expect(highlighted(page).locator("mark")).toHaveText("Escola");
  await expect(dialogOf(page).getByRole("status")).toHaveText(
    "Nothing with “esocla”. 1 with similar words"
  );
  await page.keyboard.press("Enter");
  await expect(dialogOf(page)).toBeHidden();
  expect(await clipboard(page)).toBe("A Escola\n fecha às 18h");

  await page.keyboard.press("Control+k");
  await page.keyboard.type("escola");
  await expect(similar("With similar words")).toHaveCount(1);
  await expect(highlighted(page)).toContainText("A Escola");
  await page.keyboard.press("ArrowDown");
  await expect(highlighted(page)).toContainText("a escala da semana");
  // A match that arrives goes above, and the highlight stays on its note.
  await seed(desktop, ["outra escola"]);
  await expect(results(page)).toHaveCount(3);
  await expect(results(page).nth(1)).toContainText("outra escola");
  await expect(highlighted(page)).toContainText("a escala da semana");

  // The words are read by now, and a code still means only itself.
  await fieldOf(page).fill("vaga de c#");
  await expect(results(page)).toHaveCount(1);
  await expect(similar("With similar words")).toHaveCount(0);
});

test("the highlight stays on its note while others arrive, and opens it", async ({
  desktop,
}) => {
  const page = await open(desktop, ["nota um", "nota dois", "nota três"]);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(highlighted(page)).toContainText("nota três");
  await seed(desktop, ["nota quatro"]);
  await expect(results(page)).toHaveCount(4);
  await expect(highlighted(page)).toContainText("nota três");

  await fieldOf(page).fill("nota");
  await expect(highlighted(page)).toContainText("nota quatro");
  await page.keyboard.press("ArrowDown");
  await expect(highlighted(page)).toContainText("nota três");
  const before = await highlighted(page).boundingBox();
  await seed(desktop, ["nota cinco", "outra coisa"]);
  await expect(results(page)).toHaveCount(5);
  await expect(highlighted(page)).toContainText("nota três");
  expect(await highlighted(page).boundingBox()).toEqual(before);

  await page.keyboard.press("Control+Enter");
  await expect(dialogOf(page)).toBeHidden();
  await expect(page.getByRole("article")).toContainText("nota três");
  await expect(page.locator("[data-scroller]")).toBeFocused();
  expect(await clipboard(page)).toBe("de antes");
});

test("no key is lost on the way to another field or back", async ({
  desktop,
}) => {
  const page = await open(desktop, ["um", "dois"]);
  const body = await startNote(page);
  const field = fieldOf(page);
  await body.fill("velha ");

  await atOnce(page, "^k", "a", "b");
  await expect(field).toHaveValue("ab");
  await atOnce(page, "Escape", "c", "d");
  await expect(body).toHaveValue("velha cd");
  await expect(body).toBeFocused();

  // Before the last one is gone, a search opens with the cursor in its field.
  await atOnce(page, "^k", "x", "Escape", "^k", "d", "o", "i", "s");
  await expect(field).toHaveValue("dois");
  await expect(field).toBeFocused();
  await expect(highlighted(page)).toContainText("dois");
  await atOnce(page, "Enter", "e", "f");
  await expect(body).toHaveValue("velha cdef");
  expect(await clipboard(page)).toBe("dois");

  // Another window that takes the cursor from the text.
  await page.getByRole("button", { name: "Destination:" }).click();
  await expect(page.getByRole("dialog", { name: "Keep in" })).toBeVisible();
  await atOnce(page, "Enter", "g", "h");
  await expect(body).toHaveValue("velha cdefgh");
  await atOnce(page, "^Enter", "n", "o", "v", "a");
  await expect(body).toHaveValue("nova");
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByRole("link", { name: "velha cdefgh" })).toBeVisible();
});

test("a copy the browser refuses never looks like success", async ({
  desktop,
}) => {
  const page = await open(desktop, ["copie\n  à mão"]);
  const copyFirst = async () => {
    await page.keyboard.press("Control+k");
    await expect(highlighted(page)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(dialogOf(page)).toBeHidden();
  };
  await gridOf(page).getByRole("link", { name: "copie" }).focus();
  await copyFirst();
  await expect(page.getByText("Text copied")).toBeVisible();
  await page.evaluate(async () => {
    await navigator.clipboard.writeText("de antes");
    navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
  });

  await copyFirst();
  await expect(page.getByRole("alert")).toContainText("did not let Pingo copy");
  // Not even the words of the copy before it, which would go away on their own.
  expect(await page.getByText("Text copied").count()).toBe(0);
  // The text is selected, so the keyboard alone finishes the job.
  await expect
    .poll(() => page.evaluate(() => document.getSelection()?.toString()))
    .toBe("copie\n  à mão");
  await page.keyboard.press("Control+c");
  expect(await clipboard(page)).toBe("copie\n  à mão");
});

test("a phone searches from the list and a tap opens the note", async ({
  phone,
}) => {
  await seed(phone, ["Ata da reunião", "Lista de compras"]);
  const app = await phone.newPage();
  await app.goto("/notes");
  await app.getByRole("button", { name: "Buscar" }).tap();
  const field = app.getByRole("combobox", { name: "Buscar notas" });
  await expect(field).toBeFocused();
  await field.fill("reuniao");
  await app.getByRole("option", { name: "Ata da reunião" }).tap();
  await expect(app.getByRole("article")).toContainText("Ata da reunião");
  await expect(app.getByText("Texto copiado")).toBeHidden();

  // The shortcut works over another sheet, and Escape gives it back.
  await app.getByRole("link", { name: "Editar" }).tap();
  await app.getByRole("button", { name: "Destino:" }).tap();
  const picker = app.getByRole("dialog", { name: "Guardar em" });
  await expect(picker).toBeVisible();
  await app.keyboard.press("Control+k");
  await expect(field).toBeFocused();
  await app.keyboard.press("Escape");
  await expect(field).toBeHidden();
  await expect(picker).toBeVisible();
});
