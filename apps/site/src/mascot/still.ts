/**
 * Pingo's still drawings, for the pages that are built before any browser. The
 * entry of `@pingo/mascot` reads `matchMedia` as it loads, which only a browser
 * has, so this goes straight to the file that is plain data.
 */
export type { Drawing } from "../../../../packages/mascot/src/drawings.ts";
export {
  paper,
  paperBox,
  stillFace,
} from "../../../../packages/mascot/src/drawings.ts";
