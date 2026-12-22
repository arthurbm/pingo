import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { flows, lanes, PAGE, PHOTOS, rows, screens } from "./map.ts";

/** Puts the flows, the photographs and the font into one page. */

const embed = async (type: string, path: string) =>
  `data:${type};base64,${await readFile(path, "base64")}`;

const FONT = fileURLToPath(
  import.meta.resolve("@pingo/theme/fonts/latin.woff2")
);

const photos = await Promise.all(
  Object.keys(screens).map(async (id) => [
    id,
    await embed("image/png", `${PHOTOS}/${id}.png`),
  ])
);
const map = {
  flows,
  lanes,
  photos: Object.fromEntries(photos),
  rows,
  screens,
};
const parts: Record<string, string> = {
  FONT: await embed("font/woff2", FONT),
  // Nothing in the data may close the script that holds it.
  MAP: JSON.stringify(map).replaceAll("<", "\\u003c"),
  PINGO: await embed("image/png", "public/icons/pingo-192.png"),
};

const viewer = await readFile("flow-map/viewer.html", "utf8");
await writeFile(
  PAGE,
  viewer.replaceAll(
    // In quotes, the place of the map is valid JSON until the map is there.
    /"%MAP%"|%FONT%|%PINGO%/gu,
    (place) => parts[place.replaceAll(/["%]/gu, "")] ?? ""
  )
);
console.log(`Open file://${process.cwd()}/${PAGE}`);
