import type { Page } from "@playwright/test";
import { leftOnDevice, NOTHING, openBoth } from "./at-work.ts";
import { expect, test } from "./browsers.ts";
import { gridOf, startNote } from "./computer.ts";
import { atRest } from "./sheet.ts";

/*
 * Only what needs a browser: what stays on the computer, what leaving the page
 * asks and what is on screen when access ends. The rules are in
 * `apps/web/test/work-writing.test.ts` and `apps/worker/test`.
 */

const IN_IDEAS = "Destino: Ideias. Aparece no trabalho e nos seus aparelhos";
const IN_WORK = "Destino: Trabalho. Aparece no trabalho e nos seus aparelhos";
const HOUR = 60 * 60_000;
const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const cards = (page: Page) => gridOf(page).getByRole("listitem");
/** Where a new note may go. The filter of the grid has the same names. */
const choose = (page: Page, name: string) =>
  page
    .getByRole("group", { name: "Onde guardar?" })
    .getByRole("button", { name })
    .click();
const saved = (page: Page) =>
  expect(
    page.getByRole("status").getByText("Salvo", { exact: true })
  ).toBeVisible();

/** Tries to close the page and answers that it should stay. */
const stay = async (page: Page) => {
  const asked = page.waitForEvent("dialog");
  // `page.reload` would wait for a page that never comes.
  await page.evaluate(() => {
    setTimeout(() => location.reload());
  });
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
};

test("text written at work waits for the server, and its end leaves only what was not sent", async ({
  openBrowser,
}) => {
  test.setTimeout(60_000);
  const { app, work } = await openBoth(openBrowser);
  await app.getByRole("link", { exact: true, name: "Notas" }).click();

  const body = await startNote(work);
  await work.keyboard.type("resposta do trabalho");
  await saved(work);
  await expect(cards(app)).toContainText("resposta do trabalho");
  expect(await leftOnDevice(work)).toEqual(NOTHING);

  // The next one waits, because this text is nowhere else.
  await work.context().setOffline(true);
  await work.keyboard.type(", e mais");
  await expect(work.getByText("Pendente. Sem conexão")).toBeVisible();
  await work.keyboard.press("Control+Enter");
  await expect(
    work.getByText("A próxima nota espera esta ser salva.")
  ).toBeVisible();
  await expect(body).toHaveValue("resposta do trabalho, e mais");
  await stay(work);
  await expect(body).toHaveValue("resposta do trabalho, e mais");
  await work.context().setOffline(false);
  await saved(work);
  await work.keyboard.press("Control+Enter");
  await expect(bodyOf(work)).toHaveValue("");
  await expect(bodyOf(work)).toBeFocused();
  // One that is still empty is the new one.
  const { href } = new URL(work.url());
  await work.keyboard.press("Control+Enter");
  await work.keyboard.type("segunda");
  expect(work.url()).toBe(href);
  await saved(work);
  await expect(cards(app)).toHaveCount(2);

  // The time ends with text that did not leave.
  await work.context().setOffline(true);
  await work.keyboard.type(", sem sinal");
  await expect(work.getByText("Pendente. Sem conexão")).toBeVisible();
  await work.clock.fastForward(8 * HOUR);
  await expect(
    work.getByRole("heading", { name: "O prazo de acesso acabou" })
  ).toBeVisible();
  await expect(
    work.getByRole("heading", { name: "1 texto não foi enviado" })
  ).toBeVisible();
  await expect(work.getByText("resposta do trabalho")).toHaveCount(0);
  await work.getByRole("button", { name: "Copiar meu texto" }).click();
  await expect(work.getByText("Texto copiado")).toBeVisible();
  expect(await work.evaluate(() => navigator.clipboard.readText())).toBe(
    "segunda, sem sinal"
  );
  expect(await leftOnDevice(work)).toEqual(NOTHING);
  await stay(work);

  // The clock of this computer was wrong, and the server still takes the text.
  await work.context().setOffline(false);
  await work.clock.fastForward(30_000);
  await expect(cards(app).first()).toContainText("segunda, sem sinal");
});

test("a note at work goes where the person says, and ending access clears its text", async ({
  openBrowser,
}) => {
  test.setTimeout(60_000);
  const { app, work } = await openBoth(openBrowser, ["Trabalho", "Ideias"]);
  // Nothing asks whether to leave once the owner ended it.
  work.on("dialog", (dialog) => {
    throw new Error(`Asked: ${dialog.type()}`);
  });

  const body = await startNote(work);
  await work.keyboard.type("rascunho");
  await expect(
    work.getByText("Escolha onde guardar para salvar")
  ).toBeVisible();
  await choose(work, "Ideias");
  await expect(body).toBeFocused();
  await saved(work);
  const place = work.getByRole("button", { name: "Destino:" });
  await expect(place).toHaveAccessibleName(IN_IDEAS);
  await place.click();
  const sheet = await atRest(work.getByRole("dialog", { name: "Guardar em" }));
  await expect(sheet.getByRole("button")).toHaveText(["Trabalho", "Ideias"]);
  await sheet.getByRole("button", { name: "Trabalho" }).click();
  await expect(place).toHaveAccessibleName(IN_WORK);
  await work.getByRole("button", { name: "Desfazer" }).click();
  await expect(place).toHaveAccessibleName(IN_IDEAS);

  await work.getByRole("link", { name: "Concluir" }).click();
  await cards(work).hover();
  await cards(work).getByRole("button", { name: "Mover para" }).click();
  await expect(cards(work)).toHaveCount(0);
  await work.getByRole("button", { name: "Desfazer" }).click();
  await expect(cards(work)).toHaveCount(1);
  await cards(work).hover();
  await cards(work).getByRole("button", { name: "Mover para" }).click();
  await work.clock.fastForward(8000);
  await app.getByRole("link", { exact: true, name: "Notas" }).click();
  await expect(app.getByText("Nenhuma nota aqui")).toBeVisible();

  await startNote(work);
  await choose(work, "Trabalho");
  await work.keyboard.type("não enviado");
  await saved(work);
  await work.context().setOffline(true);
  await work.keyboard.type(", segredo");
  await expect(work.getByText("Pendente. Sem conexão")).toBeVisible();
  await app.goto("/browsers");
  await app.getByRole("button", { name: "Encerrar acesso" }).click();
  const sure = await atRest(app.getByRole("alertdialog"));
  await sure.getByRole("button", { name: "Encerrar acesso" }).click();
  await expect(sure).toHaveCount(0);
  await work.context().setOffline(false);
  await expect(
    work.getByRole("heading", { name: "O acesso deste computador" })
  ).toBeVisible();
  await expect(work.getByText("segredo")).toHaveCount(0);
  expect(await leftOnDevice(work)).toEqual(NOTHING);
});
