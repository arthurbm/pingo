import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { scan } from "./scan.ts";

const PORT = process.env.PINGO_E2E_PORT ?? "5199";
/** Google is next to the app, on the development server. */
const GOOGLE = `http://localhost:${PORT}`;

const BACK = /^\/(?:$|sign-in$|allow\/)/u;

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
  // Whom nobody invited goes back to where one signs in, and whoever scanned a
  // QR code to its request.
  await page.waitForURL(({ pathname }) => BACK.test(pathname));
};

/** Signs in on a device of the person's own, which is all it takes. */
export const enter = async (page: Page, email: string) => {
  await page.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(page, email);
  await expect(
    page.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();
};

/** Shows the QR code of a work computer, and reads it as a camera would. */
export const askAtWork = async (work: Page) => {
  await work.getByRole("link", { name: "Mostrar o QR code" }).click();
  return await scan(work);
};

/** Answers with one Collection, on a phone that is in. */
export const allow = async (
  phone: Page,
  scanned: string,
  { collection, hours }: { collection: string; hours: string }
) => {
  await phone.goto(scanned);
  await phone.getByRole("button", { name: collection }).click();
  await phone.getByRole("button", { name: hours }).click();
  await phone.getByRole("button", { name: "Permitir acesso" }).click();
  await expect(
    phone.getByRole("heading", { name: "Computador liberado" })
  ).toBeVisible();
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
