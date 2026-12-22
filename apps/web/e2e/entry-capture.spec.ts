import type { Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { invite, newPerson, pickAccount } from "./people.ts";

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
/** Waits until the device holds this text, so the page may go away. */
const keptOnDevice = (page: Page, body: string) =>
  expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            const opening = indexedDB.open("pingo");
            opening.addEventListener("success", () => {
              const { result } = opening;
              const reading = result
                .transaction("notes")
                .objectStore("notes")
                .getAll();
              reading.addEventListener("success", () => {
                result.close();
                resolve(JSON.stringify(reading.result));
              });
            });
          })
      )
    )
    .toContain(body);

const signIn = async (page: Page, email: string) => {
  await page.getByRole("button", { name: "Entrar com o Google" }).tap();
  await pickAccount(page, email);
  await expect(page.locator("#app")).not.toBeEmpty();
  await page.goto("/");
};

const activate = async (page: Page) => {
  await page.getByRole("button", { name: "Ativar este navegador" }).tap();
  await page.getByRole("button", { name: "Já guardei o código" }).tap();
  await expect(bodyOf(page)).toBeFocused();
  await page.evaluate(() => navigator.serviceWorker.ready);
};

test("a browser just activated captures offline and sends one note", async ({
  phoneWithoutOwner: phone,
}) => {
  const app = await phone.newPage();
  await app.goto("/");
  const email = await newPerson(app);
  await invite(email);
  await signIn(app, email);
  await activate(app);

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
  await activate(app);
  await phone.clearCookies({ name: LOGIN_COOKIE });
  await app.reload();
  await expect(app.getByText("Sua entrada expirou.")).toBeVisible();
  await bodyOf(app).fill("ainda não enviada");
  await keptOnDevice(app, "ainda não enviada");
  await app.getByRole("link", { name: "Entrar de novo" }).tap();
  await signIn(app, bruno);
  await expect(app.getByText(bruno)).toBeVisible();
  await expect(app.getByText("ainda não enviada")).toHaveCount(0);

  await app.getByRole("button", { name: "Usar outra conta" }).tap();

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
