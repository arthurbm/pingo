import { afterEach, expect, test, vi } from "vitest";
import page from "../index.html?raw";
import mel from "../public/manifest.webmanifest?raw";
import grafite from "../public/manifest-grafite.webmanifest?raw";
import { appearance } from "../src/appearance/appearance.ts";
import themes from "../src/appearance/themes.css?raw";
import { variablesOf } from "./colors.ts";

const KEY = "pingo-appearance";

afterEach(() => {
  vi.restoreAllMocks();
  appearance.forget();
});

/** As the page finds it when it opens again. */
const reopened = () => appearance.current();

test("starts with Mel and an orange Pingo, and Grafite with a cream one", () => {
  expect(appearance.current()).toEqual({ drop: "orange", theme: "mel" });
  appearance.choose({ theme: "grafite" });
  expect(reopened()).toEqual({ drop: "cream", theme: "grafite" });
});

test("each theme remembers its own drop", () => {
  appearance.choose({ drop: "mint" });
  appearance.choose({ theme: "grafite" });
  appearance.choose({ drop: "sky" });
  appearance.choose({ theme: "mel" });
  expect(reopened()).toEqual({ drop: "mint", theme: "mel" });
  expect(appearance.drops()).toEqual({ grafite: "sky", mel: "mint" });
});

test("anything unreadable on the device counts as no choice", () => {
  for (const kept of [
    "no json",
    "null",
    "[]",
    '{"theme":"brasa"}',
    '{"theme":"mel","drops":{"mel":"toString"}}',
    '{"theme":"mel","drops":null}',
  ]) {
    localStorage.setItem(KEY, kept);
    expect(reopened(), kept).toEqual({ drop: "orange", theme: "mel" });
  }
});

test("a choice lasts until the page closes where nothing can be kept", () => {
  vi.spyOn(localStorage, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(localStorage, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  appearance.choose({ theme: "grafite" });
  appearance.choose({ drop: "sun" });
  expect(appearance.current()).toEqual({ drop: "sun", theme: "grafite" });
});

test("the page and what installs the app start in the color of the theme", () => {
  const backgroundOf = (theme: string) =>
    variablesOf(themes, { drop: "orange", theme })["--bg"];
  expect(page).toContain('data-drop="orange" data-theme="mel"');
  expect(page).toContain(
    `<meta content="${backgroundOf("mel")}" name="theme-color">`
  );
  const [first, second] = [JSON.parse(mel), JSON.parse(grafite)];
  for (const [theme, manifest] of [
    ["mel", first],
    ["grafite", second],
  ] as const) {
    expect(manifest.background_color).toBe(backgroundOf(theme));
    expect(manifest.theme_color).toBe(backgroundOf(theme));
  }
  // The same app in every other way, or the phone would install a second one.
  const { background_color, theme_color } = first;
  expect({ ...second, background_color, theme_color }).toEqual(first);
});
