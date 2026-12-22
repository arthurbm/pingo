import { execFile } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { atRest } from "./sheet.ts";

const PORT = process.env.PINGO_E2E_PORT ?? "5199";
/** Google is next to the app, on the development server. */
const GOOGLE = `http://localhost:${PORT}`;

/** Someone with a Google account, whom nobody invited yet. */
export const newPerson = async (page: Page) => {
  const email = `${crypto.randomUUID()}@example.com`;
  const added = await page.request.post(`${GOOGLE}/emulated-google/people`, {
    data: { email, subject: crypto.randomUUID() },
  });
  expect(added.ok()).toBe(true);
  return email;
};

/** Runs the operator's own command against the server under test. */
export const invite = (email: string) =>
  promisify(execFile)("node", ["scripts/invite.ts", "local", email], {
    env: { ...process.env, PINGO_PORT: PORT },
  });

/**
 * Picks the account on the page Google shows, and ends once the browser is back
 * with the app loaded. What a test expects next is then only the app's to do.
 */
export const pickAccount = async (page: Page, email: string) => {
  await page.getByRole("button", { name: email }).click();
  // Whom nobody invited goes back to where one signs in.
  await page.waitForURL(({ pathname }) => ["/", "/sign-in"].includes(pathname));
};

/** Signs in and activates the first browser. Returns the recovery code. */
export const activate = async (page: Page, email: string) => {
  await page.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(page, email);
  await page.getByRole("button", { name: "Ativar este navegador" }).click();
  const code = await page.getByLabel("Código de recuperação").innerText();
  await page.getByRole("button", { name: "Já guardei o código" }).click();
  await expect(
    page.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();
  return code;
};

/** Signs in on another browser and lets it in from a trusted one. */
export const letIn = async (trusted: Page, page: Page, email: string) => {
  await page.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(page, email);
  await trusted
    .getByRole("button", { name: "Um navegador quer entrar" })
    .click();
  await atRest(trusted.getByRole("dialog"));
  await trusted.getByRole("button", { name: "Permitir acesso" }).click();
  await expect(
    page.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();
};

const EMAILS = ".cloudflare/tmp/email";
const PIN = /^\d{6}$/mu;

/**
 * The PIN in the only email sent since `since`. The development server writes
 * each one to a file instead of sending it.
 */
export const readPin = async (since: number) => {
  let pin: string | undefined;
  await expect
    .poll(async () => {
      const files = await readdir(EMAILS, { recursive: true }).catch(() => []);
      for (const file of files.filter((name) => name.endsWith(".txt"))) {
        const path = join(EMAILS, file);
        // biome-ignore lint/performance/noAwaitInLoops: there are only a few.
        if ((await stat(path)).mtimeMs >= since) {
          pin = PIN.exec(await readFile(path, "utf8"))?.[0];
        }
      }
      return pin;
    })
    .toBeDefined();
  return pin ?? "";
};

/** Saves one note per text straight through the contract, in order. */
export const seed = async (
  browser: BrowserContext,
  texts: readonly string[],
  /** In the **Inbox** by default. */
  where: {
    readonly collection?: string | null | undefined;
    readonly hold?: number;
  } = {}
) => {
  // A write must come from the app, and a request from a test has no page.
  const headers = { origin: test.info().project.use.baseURL ?? "" };
  for (const body of texts) {
    // biome-ignore lint/performance/noAwaitInLoops: the order of the notes matters.
    const response = await browser.request.put(
      `/api/notes/${crypto.randomUUID()}`,
      {
        data: {
          baseRevision: 0,
          body,
          collection: null,
          operationId: crypto.randomUUID(),
          title: "",
          ...where,
        },
        headers,
      }
    );
    expect(response.ok()).toBe(true);
  }
};
