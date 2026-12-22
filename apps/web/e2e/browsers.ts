import type { BrowserContext, BrowserContextOptions } from "@playwright/test";
import { test as base, devices } from "@playwright/test";

const { defaultBrowserType: _, ...phoneDevice } = devices["Pixel 7"];
/** A phone-sized touch browser in Brazilian Portuguese. */
export const PHONE = { ...phoneDevice, locale: "pt-BR" };

/** Two browsers of the same owner. Each test gets a new, empty owner. */
interface Browsers {
  /** A desktop-sized browser in English. */
  readonly desktop: BrowserContext;
  /**
   * Opens another browser: another owner, size or language. Without an owner
   * it is a new browser, which has to sign in.
   */
  readonly openBrowser: (
    owner: string | undefined,
    options?: BrowserContextOptions
  ) => Promise<BrowserContext>;
  readonly owner: string;
  /** A phone-sized touch browser in Brazilian Portuguese. */
  readonly phone: BrowserContext;
  /** The same phone before anyone signed in. */
  readonly phoneWithoutOwner: BrowserContext;
}

export const test = base.extend<Browsers>({
  desktop: async ({ openBrowser, owner }, use) => {
    await use(
      await openBrowser(owner, {
        locale: "en-US",
        viewport: { height: 800, width: 1280 },
      })
    );
  },
  openBrowser: async ({ browser }, use) => {
    const opened: BrowserContext[] = [];
    await use(async (owner, options = {}) => {
      const context = await browser.newContext(options);
      opened.push(context);
      if (owner !== undefined) {
        await context.addCookies([
          {
            domain: "localhost",
            name: "pingo-dev-owner",
            path: "/",
            value: owner,
          },
        ]);
      }
      return context;
    });
    await Promise.all(opened.map((context) => context.close()));
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured argument.
  owner: async ({}, use) => {
    await use(`e2e-${crypto.randomUUID()}`);
  },
  phone: async ({ openBrowser, owner }, use) => {
    await use(await openBrowser(owner, PHONE));
  },
  phoneWithoutOwner: async ({ openBrowser }, use) => {
    await use(await openBrowser(undefined, PHONE));
  },
});

export { expect } from "@playwright/test";
