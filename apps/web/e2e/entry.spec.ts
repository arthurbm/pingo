import type { BrowserContext } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import { activate, invite, newPerson, pickAccount } from "./people.ts";
import { atRest } from "./sheet.ts";

const CODE = /^(?:[0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/u;
const TWO_DIGITS = /^\d{2}$/u;
const LOGIN_COOKIE = /session_token/u;
const computer = { locale: "en-US", viewport: { height: 800, width: 1280 } };

const openPage = async (browser: BrowserContext, path = "/") => {
  const page = await browser.newPage();
  await page.goto(path);
  return page;
};

test("an invited person activates the first browser and starts writing", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, PHONE);
  await browser.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await openPage(browser);
  const email = await newPerson(page);
  await invite(email);

  await page.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(page, email);

  // Nothing is trusted just because the login worked.
  await expect(
    page.getByRole("heading", { name: "Este aparelho é seu?" })
  ).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Ativar este navegador" }).click();

  const code = page.getByLabel("Código de recuperação");
  await expect(code).toHaveText(CODE);

  // Closed before storing it: that code is gone, and another takes its place.
  await page.reload();
  await page.getByRole("button", { name: "Criar um código novo" }).click();
  await expect(code).toHaveText(CODE);
  // Selected by hand, it is whole too, whatever the screen has room for.
  await code.click();
  expect(await page.evaluate(() => String(getSelection()))).toMatch(CODE);
  await page.getByRole("button", { name: "Copiar código" }).click();
  await expect(page.getByText("Código copiado")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await code.textContent()
  );
  await page.getByRole("button", { name: "Já guardei o código" }).click();

  const body = page.getByRole("textbox", { name: "Texto da nota" });
  await expect(body).toBeFocused();
  await expect(body).toHaveValue("");
  await body.pressSequentially("minha primeira nota");
  await expect(page.getByText("Salvo", { exact: true })).toBeVisible();

  await page.reload();
  await page.getByRole("link", { name: "Notas" }).click();
  await expect(page.getByText("minha primeira nota")).toBeVisible();
});

test("a person without an invitation is told so and can use another account", async ({
  openBrowser,
}) => {
  const page = await openPage(await openBrowser(undefined, computer));
  const email = await newPerson(page);

  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await pickAccount(page, email);

  await expect(
    page.getByRole("heading", { name: "This account was not invited" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Use another account" }).click();
  await expect(page.getByRole("button", { name: email })).toBeVisible();
});

test("a trusted browser lets another one in, and none of the notes reach it before", async ({
  openBrowser,
}) => {
  const first = await openPage(await openBrowser(undefined, PHONE));
  const email = await newPerson(first);
  await invite(email);
  await activate(first, email);
  await first.keyboard.type("só no celular");
  await expect(first.getByText("Salvo", { exact: true })).toBeVisible();

  const second = await openPage(await openBrowser(undefined, computer));
  const received: string[] = [];
  second.on("response", async (response) => {
    if (response.url().includes("/api/")) {
      received.push(await response.text().catch(() => ""));
    }
  });
  await second.getByRole("button", { name: "Sign in with Google" }).click();
  await pickAccount(second, email);
  await expect(
    second.getByRole("heading", { name: "Open Pingo where you already use it" })
  ).toBeVisible();
  const number = await second
    .getByLabel("Number", { exact: false })
    .innerText();
  expect(number).toMatch(TWO_DIGITS);

  // Refused once: the waiting browser hears it by itself and may ask again.
  await first.getByRole("button", { name: `número ${number}` }).click();
  const request = first.getByRole("dialog", {
    name: "Acesso a todas as suas notas",
  });
  await expect(request).toContainText(number);
  await atRest(request);
  await request.getByRole("button", { name: "Recusar" }).click();
  await expect(request).toBeHidden();
  await expect(
    first.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();
  await expect(
    second.getByRole("heading", { name: "This browser was not let in" })
  ).toBeVisible();
  await second.getByRole("button", { name: "Ask again" }).click();

  await first.getByRole("button", { name: "Um navegador quer entrar" }).click();
  expect(received.join("")).toContain("AwaitingApproval");
  expect(received.join("")).not.toContain("só no celular");
  await atRest(request);
  await request.getByRole("button", { name: "Permitir acesso" }).click();

  await expect(
    second.getByRole("textbox", { name: "Note text" })
  ).toBeFocused();
  await expect(
    second.getByRole("link", { name: "só no celular" })
  ).toBeVisible();
});

test("signing in again never costs text that only this window has", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, PHONE);
  const page = await openPage(browser);
  const email = await newPerson(page);
  await invite(email);
  await activate(page, email);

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
  // The same browser is still trusted, so nothing asks for approval.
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

test("a link on another site does not end a browser's trust", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, PHONE);
  const page = await openPage(browser);
  const email = await newPerson(page);
  await invite(email);
  await activate(page, email);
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
