import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import type { ScreenId } from "./map.ts";
import { flows, lanes, PAGE, PHOTOS, photosOf, rows, screens } from "./map.ts";

/** Puts the flows, the photographs and the font into one page. */

const embed = async (type: string, path: string) =>
  `data:${type};base64,${await readFile(path, "base64")}`;

const FONT = fileURLToPath(
  import.meta.resolve("@pingo/theme/fonts/latin.woff2")
);

const browser = await chromium.launch();
/** The same picture as WebP, which takes a fraction of the room. */
const develop = async (name: string) => {
  const darkroom = await browser.newPage();
  const picture = await darkroom.evaluate(
    async (png) => {
      const image = new Image();
      image.src = png;
      await image.decode();
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { height: image.height, width: image.width });
      canvas.getContext("2d")?.drawImage(image, 0, 0);
      return canvas.toDataURL("image/webp", 0.9);
    },
    await embed("image/png", `${PHOTOS}/${name}.png`)
  );
  await darkroom.close();
  return picture;
};

const photos: Record<string, Record<string, string>> = {};
const waiting = (Object.keys(screens) as ScreenId[]).flatMap((id) => {
  photos[id] = {};
  return photosOf(id).map((photo) => ({ ...photo, id }));
});
const work = async () => {
  for (let photo = waiting.pop(); photo; photo = waiting.pop()) {
    // biome-ignore lint/performance/noAwaitInLoops: four at a time are enough.
    const picture = await develop(photo.name);
    Object.assign(photos[photo.id] ?? {}, { [photo.theme]: picture });
  }
};
await Promise.all([work(), work(), work(), work()]);
await browser.close();

const parts: Record<string, string> = {
  FONT: await embed("font/woff2", FONT),
  // Nothing in the data may close the script that holds it.
  MAP: JSON.stringify({ flows, lanes, photos, rows, screens }).replaceAll(
    "<",
    "\\u003c"
  ),
  PINGO: await embed("image/png", "public/icons/pingo-192.png"),
};

const viewer = await readFile("flow-map/viewer.html", "utf8");
const page = viewer.replaceAll(
  // In quotes, the place of the map is valid JSON until the map is there.
  /"%MAP%"|%FONT%|%PINGO%/gu,
  (place) => parts[place.replaceAll(/["%]/gu, "")] ?? ""
);
await writeFile(PAGE, page);
console.log(
  `Open file://${process.cwd()}/${PAGE} (${(page.length / 1e6).toFixed(1)} MB)`
);
