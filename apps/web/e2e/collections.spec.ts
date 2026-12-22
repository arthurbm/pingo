import type { BrowserContext, Page } from "@playwright/test";
import { CHROME, expect, PHONE, test } from "./browsers.ts";
import { gridOf } from "./computer.ts";
import { askAtWork, asPage, enter, newPerson, seed } from "./people.ts";
import { atRest } from "./sheet.ts";

const NOTE_ADDRESS = /\/notes\/[\w-]+$/u;
const LOSES = "Chrome no Linux deixa de ver esta coleção na hora.";
const ENDS = "Chrome no Linux não vê mais nada além dela";
/** How a computer of the test names its system. */
const SYSTEM = /\([^)]*\)/u;
const FAVORITE_FIRST = [/Trabalho/u, /Família/u];
const PLACES = [/Inbox/u, /Trabalho/u, /Família/u, /Nova/u];
const KEPT = [/receita/u, /ata da reunião/u];
const IN_FOCUS = [/pauta/u, /ata/u];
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

test("a phone creates, changes and chooses its collections", async ({
  phone,
}) => {
  await create(phone, "Família");
  const app = await phone.newPage();
  await app.goto("/");
  await app.getByRole("button", { name: "Pingo, menu" }).tap();
  await app.getByRole("menuitem", { name: "Coleções" }).tap();
  await app.getByRole("button", { name: "Nova coleção" }).tap();
  const form = app.getByRole("dialog");
  await atRest(form);
  const name = form.getByRole("textbox");
  await expect(name).toBeFocused();
  await name.fill("família");
  await form.getByRole("button", { name: "Criar" }).tap();
  await expect(form.getByRole("alert")).toHaveText(
    "Outra coleção já tem este nome."
  );
  await name.fill("Projeto");
  await form.getByRole("radio", { name: "Conversa" }).tap();
  await form.getByRole("radio", { name: "Rosa" }).tap();
  await form.getByRole("button", { name: "Criar" }).tap();
  await expect(form).toHaveCount(0);

  await app.getByRole("button", { name: "Editar: Projeto" }).tap();
  await atRest(form);
  await expect(form.getByRole("radio", { name: "Conversa" })).toBeChecked();
  await expect(form.getByRole("radio", { name: "Rosa" })).toBeChecked();
  await name.fill("Trabalho");
  await form.getByRole("button", { name: "Salvar" }).tap();
  await expect(form).toHaveCount(0);
  await app.getByRole("button", { name: "Favorita: Trabalho" }).tap();
  await expect(notes(app)).toHaveText(FAVORITE_FIRST);

  // The favorite comes first in the picker too.
  await app.getByRole("link", { name: "Voltar ao texto" }).tap();
  const body = app.getByRole("textbox", { name: "Texto da nota" });
  await body.fill("ata da reunião");
  await app.getByRole("button", { name: "Destino:" }).tap();
  const places = app.getByRole("dialog").getByRole("button");
  await expect(places).toHaveText(PLACES);
  await places.nth(1).tap();
  await expect(
    app.getByRole("button", { name: "Destino:" })
  ).toHaveAccessibleName("Destino: Trabalho. Só aparelhos pessoais");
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
    // biome-ignore lint/performance/noAwaitInLoops: they keep the order they were created in.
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

test("the phone's list shows one collection, also after reading", async ({
  openBrowser,
  owner,
}) => {
  const phone = await openBrowser(owner, PHONE);
  const work = await create(phone, "Trabalho");
  await seed(phone, ["ata"], { collection: work, hold: 0 });
  await seed(phone, ["presente"]);
  const app = await phone.newPage();
  await app.goto("/notes");
  await filter(app, "Trabalho").tap();
  await expect(notes(app)).toHaveCount(1);
  await app.getByRole("link", { name: "ata" }).tap();
  await expect(app).toHaveURL(NOTE_ADDRESS);
  await app.goBack();
  await seed(phone, ["segredo"]);
  await seed(phone, ["pauta"], { collection: work, hold: 0 });
  await expect(notes(app)).toHaveText(IN_FOCUS);
  await filter(app, "Mostrar tudo").tap();
  await expect(notes(app)).toHaveCount(4);
});
