import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { BrowserContext, Page } from "@playwright/test";
import { devices } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { STATE } from "./state.ts";

const CODE = /^(?:[0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/u;
const LOGIN_COOKIE = /session_token/u;
const { defaultBrowserType: _, ...phoneDevice } = devices["Pixel 7"];
const phone = { ...phoneDevice, locale: "pt-BR" };
const computer = { locale: "en-US", viewport: { height: 800, width: 1280 } };

/** Someone with a Google account, whom nobody invited yet. */
const newPerson = async (page: Page) => {
  const email = `${crypto.randomUUID()}@example.com`;
  const added = await page.request.post("/emulated-google/people", {
    data: { email, subject: crypto.randomUUID() },
  });
  expect(added.ok()).toBe(true);
  return email;
};

/** Runs the operator's own command against the server under test. */
const invite = (email: string) =>
  promisify(execFile)("node", ["scripts/invite.ts", "local", email], {
    env: { ...process.env, PINGO_STATE: STATE },
  });

/** Picks the account on the page Google shows. */
const pickAccount = (page: Page, email: string) =>
  page.getByRole("button", { name: email }).click();

const openPage = async (browser: BrowserContext, path = "/") => {
  const page = await browser.newPage();
  await page.goto(path);
  return page;
};

/** Signs in and activates the first browser, up to the empty editor. */
const activate = async (page: Page, email: string) => {
  await page.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(page, email);
  await page.getByRole("button", { name: "Ativar este navegador" }).click();
  await page.getByRole("button", { name: "Já guardei o código" }).click();
  await expect(
    page.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();
};

test("an invited person activates the first browser and starts writing", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, phone);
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

test("a code that was never confirmed is replaced after a reload", async ({
  openBrowser,
}) => {
  const page = await openPage(await openBrowser(undefined, phone));
  const email = await newPerson(page);
  await invite(email);
  await page.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(page, email);
  await page.getByRole("button", { name: "Ativar este navegador" }).click();
  const code = page.getByLabel("Código de recuperação");
  await expect(code).toHaveText(CODE);
  const first = await code.textContent();

  await page.reload();
  await page.getByRole("button", { name: "Criar um código novo" }).click();

  await expect(code).toHaveText(CODE);
  await expect(code).not.toHaveText(first ?? "");
  await page.getByRole("button", { name: "Já guardei o código" }).click();
  await expect(
    page.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();
});

test("a second browser waits, and none of the notes reach it", async ({
  openBrowser,
}) => {
  const first = await openPage(await openBrowser(undefined, phone));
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
    second.getByRole("heading", {
      name: "This browser is waiting for approval",
    })
  ).toBeVisible();
  await second.goto("/notes");
  await expect(
    second.getByRole("heading", {
      name: "This browser is waiting for approval",
    })
  ).toBeVisible();
  expect(received.join("")).toContain("AwaitingApproval");
  expect(received.join("")).not.toContain("só no celular");

  await second.getByRole("button", { name: "Use another account" }).click();
  await expect(
    second.getByRole("button", { name: "Sign in with Google" })
  ).toBeVisible();
});

test("text written after the sign-in expired is saved once it is back", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, phone);
  const page = await openPage(browser);
  const email = await newPerson(page);
  await invite(email);
  await activate(page, email);

  await browser.clearCookies({ name: LOGIN_COOKIE });
  await page.reload();
  const body = page.getByRole("textbox", { name: "Texto da nota" });
  await body.fill("escrita sem entrada");
  const notice = page.getByText("Sua entrada expirou.");
  await expect(notice).toBeVisible();

  const [again] = await Promise.all([
    browser.waitForEvent("page"),
    page.getByRole("link", { name: "Entrar de novo" }).click(),
  ]);
  await again.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(again, email);
  // The same browser is still trusted, so nothing asks for approval.
  await expect(
    again.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();

  await expect(notice).toBeHidden({ timeout: 35_000 });
  await expect(body).toHaveValue("escrita sem entrada");
  await expect(page.getByText("Salvo", { exact: true })).toBeVisible({
    timeout: 35_000,
  });
});
