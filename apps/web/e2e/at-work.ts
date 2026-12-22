import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { CHROME, expect, PHONE } from "./browsers.ts";
import { inTheApp } from "./computer.ts";
import { allow, askAtWork, asPage, enter, newPerson } from "./people.ts";

export const computer = {
  locale: "pt-BR",
  permissions: ["clipboard-read", "clipboard-write"],
  userAgent: CHROME,
  viewport: { height: 800, width: 1280 },
};

/** Google sends a personal browser back here. The work browser never goes. */
export const SERVER = `http://localhost:${process.env.PINGO_E2E_PORT ?? "5199"}`;

/** What the site left on the device. */
export const leftOnDevice = (page: Page) =>
  page.evaluate(async () => ({
    caches: await caches.keys(),
    databases: (await indexedDB.databases()).length,
    install: document.querySelector("link[rel=manifest]"),
    local: localStorage.length,
    session: sessionStorage.length,
    workers: (await navigator.serviceWorker.getRegistrations()).length,
  }));

/** What a work browser leaves, whatever happened there. */
export const NOTHING = {
  caches: [],
  databases: 0,
  install: null,
  local: 0,
  session: 0,
  workers: 0,
};

/**
 * A phone and a work browser that may see these for eight hours, both open.
 * Their clocks can be moved.
 */
export const openBoth = async (
  open: (
    owner: undefined,
    options: BrowserContextOptions
  ) => ReturnType<Browser["newContext"]>,
  collections: readonly string[] = ["Trabalho"]
) => {
  const app = await (await open(undefined, PHONE)).newPage();
  const work = await (await open(undefined, computer)).newPage();
  await Promise.all([app.clock.install(), work.clock.install()]);
  await app.goto(SERVER);
  const email = await newPerson(app);
  await enter(app, email);

  // The screens of this part have a test of their own.
  const headers = await asPage(app.request, SERVER);
  for (const name of collections) {
    // biome-ignore lint/performance/noAwaitInLoops: they keep this order.
    const made = await app.request.put(
      `${SERVER}/api/collections/${crypto.randomUUID()}`,
      { data: { color: "blue", icon: "briefcase", name }, headers }
    );
    expect(made.ok()).toBe(true);
  }
  await work.goto("/");
  await allow(app, new URL(await askAtWork(work)).pathname, {
    collections,
    hours: "8 horas",
  });
  await expect(
    work.getByText(`Vê só ${collections.join(" e ")}, até `)
  ).toBeVisible();
  await app.getByRole("link", { name: "Voltar às notas" }).click();
  await inTheApp(app);
  return { app, work };
};
