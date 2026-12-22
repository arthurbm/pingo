import type { Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { keptOnDevice } from "./device.ts";
import { invite, newPerson, pickAccount } from "./people.ts";
import { atRest } from "./sheet.ts";

/**
 * Signing in and keeping text on the device, together, on the built app.
 * Google sends the browser back to the development server, which shares its
 * cookies with the built app, so each sign-in ends by opening the app again.
 */

const LOGIN_COOKIE = /session_token/u;
const PENDING = /Pendente/u;

const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const rows = (page: Page) => page.getByRole("listitem");
const openList = (page: Page) =>
  page.getByRole("link", { exact: true, name: "Notas" }).tap();

const isOfWhoSignedIn = (page: Page) =>
  page
    .evaluate(async () => {
      const { owner } = await (await fetch("/api/browser")).json();
      return owner === localStorage.getItem("pingo-personal-owner");
    })
    // The page is on its way to the other person.
    .catch(() => false);

const signIn = async (page: Page, email: string) => {
  await page.getByRole("button", { name: "Entrar com o Google" }).tap();
  await pickAccount(page, email);
  await page.goto("/");
  // It opens from memory, as whoever used it last, until the server answers.
  await expect.poll(() => isOfWhoSignedIn(page)).toBe(true);
  await expect(bodyOf(page)).toBeFocused();
  await page.evaluate(() => navigator.serviceWorker.ready);
};

test("a browser just signed in captures offline and sends one note", async ({
  phoneWithoutOwner: phone,
}) => {
  const app = await phone.newPage();
  await app.goto("/");
  const email = await newPerson(app);
  await invite(email);
  await signIn(app, email);

  await phone.setOffline(true);
  await app.keyboard.type("ideia no metrô");
  await expect(
    app.getByRole("status").filter({ hasText: "Pendente. Sem conexão" })
  ).toBeVisible();
  await keptOnDevice(app, "ideia no metrô");
  await app.reload();
  await expect(bodyOf(app)).toHaveValue("ideia no metrô");

  await phone.setOffline(false);
  await openList(app);
  await expect(rows(app)).toHaveCount(1);
  await expect(rows(app).filter({ hasText: PENDING })).toHaveCount(0);

  // What the server has, without this browser's own copy.
  await app.evaluate(() => indexedDB.deleteDatabase("pingo"));
  await app.reload();
  await expect(rows(app)).toHaveCount(1);
  await expect(rows(app)).toContainText("ideia no metrô");
});

test("text written after the sign-in expired waits for its owner, even past a sign-out", async ({
  phoneWithoutOwner: phone,
}) => {
  const app = await phone.newPage();
  await app.goto("/");
  const [ana, bruno] = [await newPerson(app), await newPerson(app)];
  await Promise.all([invite(ana), invite(bruno)]);
  await signIn(app, ana);
  await phone.clearCookies({ name: LOGIN_COOKIE });
  await app.reload();
  await expect(app.getByText("Sua entrada expirou.")).toBeVisible();
  await bodyOf(app).fill("ainda não enviada");
  await keptOnDevice(app, "ainda não enviada");
  await app.getByRole("link", { name: "Entrar de novo" }).tap();
  await signIn(app, bruno);
  await expect(bodyOf(app)).toHaveValue("");
  await openList(app);
  await expect(app.getByText("Nenhuma nota aqui")).toBeVisible();
  await expect(app.getByText("ainda não enviada")).toHaveCount(0);

  await app.getByRole("link", { name: "Voltar ao texto" }).tap();
  await app.getByRole("button", { name: "Pingo, menu" }).tap();
  await app.getByRole("menuitem", { name: "Sair" }).tap();
  const sheet = app.getByRole("alertdialog", { name: "Sair do Pingo?" });
  await atRest(sheet);
  await sheet.getByRole("button", { name: "Sair" }).tap();

  await expect(
    app.getByRole("button", { name: "Entrar com o Google" })
  ).toBeVisible();
  expect(
    await app.evaluate(async () => ({
      caches: await caches.keys(),
      storage: Object.keys(localStorage),
      workers: (await navigator.serviceWorker.getRegistrations()).length,
    }))
  ).toEqual({ caches: [], storage: [], workers: 0 });
  await signIn(app, ana);
  await openList(app);
  await expect(rows(app)).toHaveCount(1);
  await expect(rows(app)).toContainText("ainda não enviada");
  await expect(rows(app).filter({ hasText: PENDING })).toHaveCount(0);
});
