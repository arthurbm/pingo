import type {
  BrowserContext,
  BrowserContextOptions,
  Page,
} from "@playwright/test";
import { test as base, devices } from "@playwright/test";

const { defaultBrowserType: _, ...phoneDevice } = devices["Pixel 7"];
/** A phone-sized touch browser in Brazilian Portuguese. */
export const PHONE = { ...phoneDevice, locale: "pt-BR" };

/** A headless browser gives itself a name that the app does not know. */
export const CHROME = devices["Desktop Chrome"].userAgent;

/**
 * How many times slower than this computer the pages run. A larger number finds
 * what only goes wrong on a slow machine: `PINGO_E2E_SLOWER=4 pnpm test:e2e`.
 */
const SLOWER = Number(process.env.PINGO_E2E_SLOWER ?? "1");

const slowDown = async (page: Page) => {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
};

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
      if (SLOWER > 1) {
        context.on("page", (page) => {
          // One that closed already has nothing to slow down.
          slowDown(page).catch(() => undefined);
        });
      }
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
