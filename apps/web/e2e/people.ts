import { OWNER_HEADER } from "@pingo/domain";
import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { inTheApp } from "./computer.ts";
import { scan } from "./scan.ts";

const PORT = process.env.PINGO_E2E_PORT ?? "5199";
/** Google is next to the app, on the development server. */
const GOOGLE = `http://localhost:${PORT}`;

const BACK = /^\/(?:$|sign-in$|allow\/)/u;

/** Someone with a Google account, whom Pingo never saw. */
export const newPerson = async (
  page: Page,
  account: { readonly emailVerified?: boolean } = {}
) => {
  const email = `${crypto.randomUUID()}@example.com`;
  const added = await page.request.post(`${GOOGLE}/emulated-google/people`, {
    data: { email, subject: crypto.randomUUID(), ...account },
  });
  expect(added.ok()).toBe(true);
  return email;
};

/**
 * Picks the account on the page Google shows, and ends once the browser is back
 * with the app loaded. What a test expects next is then only the app's to do.
 */
export const pickAccount = async (page: Page, email: string) => {
  await page.getByRole("button", { name: email }).click();
  // Who could not sign in goes back to where one does, and whoever scanned a QR
  // code to its request.
  await page.waitForURL(({ pathname }) => BACK.test(pathname));
};

/** Signs in on a device of the person's own, which is all it takes. */
export const enter = async (page: Page, email: string) => {
  await page.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(page, email);
  await inTheApp(page);
};

/** Shows the QR code of a work computer, and reads it as a camera would. */
export const askAtWork = async (work: Page) => {
  await work.getByRole("link", { name: "Mostrar o QR code" }).click();
  return await scan(work);
};

/** Answers with these **Collections**, on a phone that is in. */
export const allow = async (
  phone: Page,
  scanned: string,
  { collections, hours }: { collections: readonly string[]; hours: string }
) => {
  await phone.goto(scanned);
  for (const name of collections) {
    // biome-ignore lint/performance/noAwaitInLoops: one tap after the other.
    await phone.getByRole("button", { name }).click();
  }
  await phone.getByRole("button", { name: hours }).click();
  await phone.getByRole("button", { name: "Permitir acesso" }).click();
  await expect(
    phone.getByRole("heading", { name: "Computador liberado" })
  ).toBeVisible();
};

/**
 * What the app sends along with each request: that it comes from the app, and
 * whose page it is. A request from a test has no page.
 */
export const asPage = async (
  request: APIRequestContext,
  origin = test.info().project.use.baseURL ?? ""
) => {
  const current = await request.get(`${origin}/api/browser`);
  const { owner } = await current.json();
  return { [OWNER_HEADER]: String(owner), origin };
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
  const headers = await asPage(browser.request);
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
    expect(response.ok(), await response.text()).toBe(true);
  }
};
