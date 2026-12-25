import { mkdirSync, rmSync } from "node:fs";
import { parseArgs } from "node:util";
import type { Page } from "@playwright/test";
import { chromium } from "@playwright/test";
import { preview } from "vite";
import { build, SITE } from "./build.ts";
import { film } from "./motion/film.ts";
import { record, scrollThrough, summaryOf } from "./motion/recording.ts";

/**
 * Reads the built page as a visitor would, and leaves what a review of the
 * movement needs in `motion-report`: sheets of pictures to look at, and where
 * Pingo covers text, goes missing or arrives late. See docs/agents/testing.md.
 */
const { values } = parseArgs({
  options: {
    lang: { default: "pt", type: "string" },
    speed: { default: "1", type: "string" },
  },
});
const speed = Number(values.speed);
if (!((values.lang === "pt" || values.lang === "en") && speed > 0)) {
  throw new Error("Use --lang pt or en, and --speed in screens a second");
}

const REPORT = `${SITE}motion-report`;
const screens = {
  computer: { height: 900, width: 1440 },
  phone: { height: 844, width: 390 },
};
/** A phone of the middle range, compared with this computer. */
const SLOWER = 4;
const REST_MS = 3000;

const open = async (page: Page, story: string) => {
  await page.goto(story);
  await page.locator("html[data-live]").waitFor();
  // His first dive ends, and the page is at rest.
  await page.waitForTimeout(REST_MS);
};

/** How much of the time the page keeps the processor busy, in percent. */
const busy = async (page: Page, during: () => Promise<unknown>) => {
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const read = async () => {
    const { metrics } = await session.send("Performance.getMetrics");
    const of = (name: string) =>
      metrics.find((metric) => metric.name === name)?.value ?? 0;
    return { task: of("TaskDuration"), time: of("Timestamp") };
  };
  const before = await read();
  await during();
  const after = await read();
  await session.detach();
  return `${Math.round((100 * (after.task - before.task)) / (after.time - before.time))}%`;
};

build("production");
const server = await preview({
  configFile: `${SITE}vite.worker.config.ts`,
  logLevel: "warn",
  preview: { port: 0 },
  root: SITE,
});
const address = `${server.resolvedUrls?.local[0]}${values.lang}/`;
const browser = await chromium.launch();
try {
  rmSync(REPORT, { force: true, recursive: true });
  mkdirSync(REPORT);
  for (const [name, viewport] of Object.entries(screens)) {
    const page = await browser.newPage({ viewport });
    await open(page, address);
    const develop = await film(page);
    const stop = await record(page);
    await scrollThrough(page, speed);
    await page.waitForTimeout(REST_MS);
    const summary = summaryOf(await stop());
    await develop(`${REPORT}/${name}`, viewport.width > viewport.height);
    await page.close();
    console.log(`\n${name}\n${summary}`);
  }

  // Without the film, which costs time of its own.
  const page = await browser.newPage({ viewport: screens.phone });
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
  await open(page, address);
  const atRest = await busy(page, () => page.waitForTimeout(REST_MS));
  const scrolling = await busy(page, () => scrollThrough(page, speed));
  console.log(`\nphone, processor ${SLOWER} times slower`);
  console.log(`busy at rest      ${atRest}\nbusy scrolling    ${scrolling}`);
  console.log(`\nSheets: ${REPORT}`);
} finally {
  await browser.close();
  await server.close();
}
