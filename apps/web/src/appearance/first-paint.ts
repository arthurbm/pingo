/**
 * Runs before the page is drawn, so that it never shows in another theme first.
 * `first-paint-plugin.ts` makes it a script of its own: the page waits for it,
 * and the content security policy refuses one written into the page.
 */
import { marker } from "../owner-marker.ts";
import { appearance } from "./appearance.ts";

appearance.paint();

// Somebody who is in finds the grid at these two addresses, so the page can show
// where it goes. Everyone else may find another screen.
if (marker.get() !== undefined && ["/", "/notes"].includes(location.pathname)) {
  document.documentElement.dataset.opens = "";
}
