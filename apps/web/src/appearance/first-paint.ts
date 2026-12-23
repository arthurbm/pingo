/**
 * Runs before the page is drawn, so that it never shows in another theme first.
 * `first-paint-plugin.ts` makes it a script of its own: the page waits for it,
 * and the content security policy refuses one written into the page.
 */
import { appearance } from "./appearance.ts";

appearance.paint();
