import type { BrowserDescription } from "@pingo/domain";

/**
 * The first match wins. Most browsers also name the ones they descend from, so
 * those come last.
 */
const NAMES: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(?:A|iOS)?\//u, "Edge"],
  [/\bOPR\//u, "Opera"],
  [/\bSamsungBrowser\//u, "Samsung Internet"],
  [/\b(?:Firefox|FxiOS)\//u, "Firefox"],
  [/\b(?:Chrome|CriOS)\//u, "Chrome"],
  [/\bVersion\/.+\bSafari\//u, "Safari"],
];

const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/\bAndroid\b/u, "Android"],
  [/\biPhone\b/u, "iPhone"],
  [/\biPad\b/u, "iPad"],
  [/\bWindows\b/u, "Windows"],
  [/\bCrOS\b/u, "ChromeOS"],
  [/\bMacintosh\b/u, "macOS"],
  [/\bLinux\b/u, "Linux"],
];

const find = (known: typeof NAMES, agent: string) =>
  known.find(([pattern]) => pattern.test(agent))?.[1] ?? null;

/**
 * What to call a browser, from its `User-Agent`. Only this is stored. It is what
 * the browser says about itself, so it helps to recognize one and proves
 * nothing. The matching number is what tells two of them apart.
 */
export const describeBrowser = (agent = ""): BrowserDescription => ({
  name: find(NAMES, agent),
  system: find(SYSTEMS, agent),
});
