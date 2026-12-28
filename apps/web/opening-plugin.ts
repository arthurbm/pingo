import type { Plugin } from "vite";
// Straight to the plain data: the entry of the package needs a browser.
import type { Drawing } from "../../packages/mascot/src/drawings.ts";
import { stillFace } from "../../packages/mascot/src/drawings.ts";

const PLACE = "<!-- pingo -->";

const markup = ({ attrs, children, tag }: Drawing): string => {
  const written = Object.entries(attrs)
    .map(([name, value]) => ` ${name}="${value}"`)
    .join("");
  return `<${tag}${written}>${children.map(markup).join("")}</${tag}>`;
};

/** Draws Pingo in what `index.html` shows while the script of the app loads. */
export const opening = (): Plugin => ({
  name: "pingo:opening",
  transformIndexHtml: (html) => {
    if (!html.includes(PLACE)) {
      throw new Error(`index.html has no ${PLACE}`);
    }
    return html.replace(PLACE, markup(stillFace("opening-face")));
  },
});
