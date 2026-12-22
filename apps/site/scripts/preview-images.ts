import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { dev } from "astro";

/**
 * Photographs the preview image of each language into `src/preview`. Run it
 * after changing the word, the first sentence or Pingo's face.
 */
const root = fileURLToPath(new URL("..", import.meta.url));
const server = await dev({ logLevel: "warn", root, server: { port: 0 } });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { height: 630, width: 1200 },
  });
  const images = new Map<string, Buffer>();
  for (const folder of ["pt", "en"]) {
    // biome-ignore lint/performance/noAwaitInLoops: one page, one after the other.
    await page.goto(
      `http://localhost:${server.address.port}/preview/${folder}/`
    );
    await page.evaluate(() => document.fonts.ready);
    images.set(folder, await page.screenshot());
  }
  // Only now, because each new file makes the server load the page again.
  for (const [folder, image] of images) {
    writeFileSync(`${root}src/preview/preview-${folder}.png`, image);
  }
} finally {
  await browser.close();
  await server.stop();
}
