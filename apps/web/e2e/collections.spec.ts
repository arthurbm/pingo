import type { BrowserContext, Page } from "@playwright/test";
import { CHROME, expect, test } from "./browsers.ts";
import { gridOf } from "./computer.ts";
import { askAtWork, asPage, enter, newPerson, seed } from "./people.ts";
import { atRest } from "./sheet.ts";

const NOTE_ADDRESS = /\/notes\/[\w-]+$/u;
const LOSES = "Chrome no Linux deixa de ver esta coleção na hora.";
const ENDS = "Chrome no Linux não vê mais nada além dela";
/** How a computer of the test names its system. */
const SYSTEM = /\([^)]*\)/u;
const KEPT = [/receita/u, /ata da reunião/u];
const SHOW_ONLY = /^(?:Show only|Mostrar só)$/u;

/** Creates one straight through the contract. */
const create = async (browser: BrowserContext, name: string) => {
  const id = crypto.randomUUID();
  const response = await browser.request.put(`/api/collections/${id}`, {
    data: { color: "blue", icon: "briefcase", name },
    headers: await asPage(browser.request),
  });
  expect(response.ok()).toBe(true);
  return id;
};

const filters = (page: Page) => page.getByRole("group", { name: SHOW_ONLY });
const filter = (page: Page, name: string) =>
  filters(page).getByRole("button", { name });
const notes = (page: Page) => page.getByRole("listitem");

test("Focus Mode limits the grid until the person leaves it", async ({
  desktop,
}) => {
  const work = await create(desktop, "Work");
  await seed(desktop, ["minutes", "agenda"], { collection: work, hold: 0 });
  await seed(desktop, ["gift for Joana"]);
  const page = await desktop.newPage();
  await page.goto("/");
  await expect(notes(page)).toHaveCount(3);

  await filter(page, "Work").focus();
  await page.keyboard.press("Enter");
  await expect(notes(page)).toHaveCount(2);
  await expect(filter(page, "Work")).toHaveAttribute("aria-pressed", "true");
  await expect(filter(page, "Work")).toBeFocused();
  await expect(filter(page, "Inbox")).toHaveCount(0);

  // It is still on after reading.
  const agenda = gridOf(page).getByRole("link", { name: "agenda" });
  await agenda.click();
  await expect(page).toHaveURL(NOTE_ADDRESS);
  // What arrives elsewhere neither shows nor counts.
  await seed(desktop, ["call the plumber"]);
  await page.keyboard.press("Escape");
  await expect(agenda).toBeFocused();
  await expect(notes(page)).toHaveCount(2);
  await expect(page.getByText("new note")).toHaveCount(0);

  // A new note is private, whatever is in focus.
  await page.keyboard.press("Control+Enter");
  await expect(
    page.getByRole("button", { name: "Destination: Inbox." })
  ).toBeVisible();
  await page.keyboard.type("a private thought");
  await page.getByRole("link", { name: "Done" }).click();
  await expect(page.getByText("Note kept in the Inbox")).toBeVisible();
  await expect(notes(page)).toHaveCount(2);
  await expect(agenda).toBeFocused();

  await filter(page, "Show everything").click();
  await expect(notes(page)).toHaveCount(5);
  await expect(filter(page, "Work")).toBeFocused();
  await filter(page, "Inbox").click();
  await expect(notes(page)).toHaveCount(3);
});

test("deleting a collection says what work loses, and work loses it at once", async ({
  openBrowser,
  phoneWithoutOwner: phone,
}) => {
  const app = await phone.newPage();
  await app.goto("/");
  await enter(app, await newPerson(app));
  const form = app.getByRole("dialog");
  for (const [name, text] of [
    ["Trabalho", "ata da reunião"],
    ["Família", "receita"],
  ] as const) {
    const collection = await create(phone, name);
    await seed(phone, [text], { collection, hold: 0 });
  }

  const computer = await openBrowser(undefined, {
    locale: "pt-BR",
    userAgent: CHROME.replace(SYSTEM, "(X11; Linux x86_64)"),
    viewport: { height: 800, width: 1280 },
  });
  const work = await computer.newPage();
  await work.goto("/");
  await app.goto(await askAtWork(work));
  await app.getByRole("button", { name: "Trabalho" }).tap();
  await app.getByRole("button", { name: "Família" }).tap();
  await app.getByRole("button", { name: "Permitir acesso" }).tap();
  await expect(notes(work)).toHaveCount(2);

  // Work filters what it may see, and has nowhere to change it.
  await expect(filters(work).getByRole("button")).toHaveText([
    "Trabalho",
    "Família",
  ]);
  await filter(work, "Trabalho").click();
  await expect(notes(work)).toHaveCount(1);
  await expect(notes(work)).toContainText("ata da reunião");

  const remove = async (collection: string, loss: string) => {
    await app.goto("/collections");
    await app.getByRole("button", { name: `Editar: ${collection}` }).tap();
    await atRest(form);
    await form.getByRole("button", { name: "Excluir coleção" }).tap();
    const sure = app.getByRole("alertdialog", {
      name: `Excluir ${collection}?`,
    });
    await expect(sure).toContainText("A nota dela é mantida");
    await expect(sure).toContainText(loss);
    await atRest(sure);
    await expect(sure.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await sure.getByRole("button", { name: "Excluir" }).tap();
    await expect(sure).toHaveCount(0);
    await expect(app.getByText("Excluída. 1 nota na Inbox")).toBeVisible();
  };
  await remove("Trabalho", LOSES);
  // The filter that was on went with it, and so did its note.
  await expect(notes(work)).toHaveCount(1);
  await expect(notes(work)).toContainText("receita");
  await expect(filters(work)).toHaveCount(0);
  await remove("Família", ENDS);
  await expect(
    work.getByRole("heading", { name: "O acesso deste computador" })
  ).toBeVisible();

  await app.goto("/notes");
  await expect(notes(app)).toHaveText(KEPT);
  await expect(filters(app)).toHaveCount(0);
});
