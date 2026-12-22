import type { BrowserContext } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import { enter, newPerson, pickAccount } from "./people.ts";
import { atRest } from "./sheet.ts";

const LOGIN_COOKIE = /session_token/u;
const computer = { locale: "en-US", viewport: { height: 800, width: 1280 } };

const openPage = async (browser: BrowserContext, path = "/") => {
  const page = await browser.newPage();
  await page.goto(path);
  return page;
};

test("anyone signs in with Google and starts writing", async ({
  openBrowser,
}) => {
  const page = await openPage(await openBrowser(undefined, PHONE));
  const email = await newPerson(page);

  // Both answers are there, and the one that opens everything says so.
  await expect(
    page.getByRole("heading", { name: "De quem é este aparelho?" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Computador do trabalho" })
  ).toBeVisible();
  await expect(page.getByText("Abre todas as suas notas")).toBeVisible();
  await page.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(page, email);

  const body = page.getByRole("textbox", { name: "Texto da nota" });
  await expect(body).toBeFocused();
  await expect(body).toHaveValue("");
  await body.pressSequentially("minha primeira nota");
  await expect(page.getByText("Salvo", { exact: true })).toBeVisible();

  await page.reload();
  await page.getByRole("link", { name: "Notas" }).click();
  await expect(page.getByText("minha primeira nota")).toBeVisible();
});

test("a person Google has not verified is told so and can use another account", async ({
  openBrowser,
}) => {
  const page = await openPage(await openBrowser(undefined, computer));
  const email = await newPerson(page, { emailVerified: false });

  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await pickAccount(page, email);

  await expect(
    page.getByRole("heading", { name: "Google has not verified this email" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Use another account" }).click();
  await expect(page.getByRole("button", { name: email })).toBeVisible();
});

test("another device opens every note, and the first one hears of it", async ({
  openBrowser,
}) => {
  const phone = await openBrowser(undefined, PHONE);
  const first = await openPage(phone);
  const email = await newPerson(first);
  await enter(first, email);
  await first.keyboard.type("só no celular");
  await expect(first.getByText("Salvo", { exact: true })).toBeVisible();
  const notice = first.getByRole("button", { name: "Um novo aparelho entrou" });
  await expect(notice).toHaveCount(0);

  const second = await openPage(await openBrowser(undefined, computer));
  const signIn = second.getByRole("button", { name: "Sign in with Google" });
  await signIn.click();
  await pickAccount(second, email);
  await expect(
    second.getByRole("link", { name: "só no celular" })
  ).toBeVisible();

  // It was open, so it hears at once. That one is not of this person.
  await notice.click();
  const sheet = first.getByRole("dialog", { name: "Este aparelho é seu?" });
  await atRest(sheet);
  await expect(sheet).toContainText("vê todas as suas notas");
  await expect(sheet).toContainText("sua conta Google");
  await sheet.getByRole("button", { name: "Encerrar acesso" }).click();
  await expect(sheet).toBeHidden();
  await expect(notice).toHaveCount(0);
  await expect(
    second.getByRole("heading", { name: "This device's access was ended" })
  ).toBeVisible();
  await expect(second.getByText("só no celular")).toHaveCount(0);

  // Closed this time, it hears when it opens, and only until it answers.
  await first.close();
  await signIn.click();
  await pickAccount(second, email);
  await expect(
    second.getByRole("link", { name: "só no celular" })
  ).toBeVisible();
  const reopened = await openPage(phone);
  const later = reopened.getByRole("button", {
    name: "Um novo aparelho entrou",
  });
  await later.click();
  await atRest(reopened.getByRole("dialog"));
  await reopened.getByRole("button", { name: "Sim, é meu" }).click();
  await expect(later).toHaveCount(0);
  await reopened.reload();
  await expect(
    reopened.getByRole("textbox", { name: "Texto da nota" })
  ).toBeVisible();
  await expect(reopened.getByRole("link", { name: "Notas" })).toBeVisible();
  await expect(later).toHaveCount(0);
});

test("signing in again never costs text that only this window has", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, PHONE);
  const page = await openPage(browser);
  const email = await newPerson(page);
  await enter(page, email);

  await browser.clearCookies({ name: LOGIN_COOKIE });
  await page.reload();
  const body = page.getByRole("textbox", { name: "Texto da nota" });
  const notice = page.getByText("Sua entrada expirou.");
  await expect(notice).toBeVisible();
  await body.focus();

  // The device refuses the text, and the tap comes before anyone knows that.
  // Leaving this window would lose it.
  const [again] = await Promise.all([
    browser.waitForEvent("page"),
    page.getByRole("link", { name: "Entrar de novo" }).evaluate((link) => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
      document.execCommand("insertText", false, "escrita sem entrada");
      (link as HTMLElement).click();
    }),
  ]);
  await again.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(again, email);
  await expect(
    again.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();

  // Coming back to the first window tries again at once.
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  );
  await expect(notice).toBeHidden();
  await expect(body).toHaveValue("escrita sem entrada");
  await expect(page.getByText("Salvo", { exact: true })).toBeVisible();
});

test("a link on another site does not end the access of a browser", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, PHONE);
  const page = await openPage(browser);
  const email = await newPerson(page);
  await enter(page, email);
  // Another site for the browser, answered here and not by any server.
  const elsewhere = "http://elsewhere.test/";
  await page.route(elsewhere, (route) =>
    route.fulfill({ body: "<body></body>", contentType: "text/html" })
  );
  const target = new URL("/api/browser", page.url());
  const arrived = page.waitForRequest("**/api/browser");

  await page.goto(elsewhere);
  await page.evaluate((href) => {
    const link = document.createElement("a");
    link.href = href;
    document.body.append(link);
    link.click();
  }, target.href);

  // Only the login came along.
  const cookies = (await (await arrived).allHeaders()).cookie;
  expect(cookies).toContain("session_token");
  expect(cookies).not.toContain("pingo-browser");
  await page.waitForURL(target.href);
  // Asks the server, because the app opens from memory before it does.
  await page.goto("/");
  const current = await page.evaluate(async () =>
    (await fetch("/api/browser")).json()
  );
  expect(current.status).toMatchObject({ _tag: "Trusted" });
});

test("a file of another version is missing, and every screen has the page", async ({
  request,
}) => {
  // Its page instead would be kept as the script, and the app would not start.
  const missing = await request.get("/assets/index-before.js");
  expect(missing.status()).toBe(404);

  const screen = await request.get("/notes/some-note");
  expect(screen.status()).toBe(200);
  expect(await screen.text()).toContain('<div id="app">');
});
