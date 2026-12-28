import { drops, variables } from "@pingo/mascot";
import { describe, expect, it, test } from "vitest";
import type { Color } from "./colors.ts";
import { apart, colorOf, contrast, over, variablesOf } from "./colors.ts";
import { themes } from "./themes.ts";

const THEMES = ["mel", "grafite"] as const;
const DROPS = ["orange", "cream", "sun", "guava", "mint", "sky"] as const;

/** WCAG 2.2 AA: words, and what a person must see to use something. */
const WORDS = 4.5;
const SIGNS = 3;
/** Clearly another color, and not a shade of the same one. */
const DISTINCT = 0.1;

/** Everything something can be written on. */
const SURFACES = [
  "bg",
  "panel",
  "tint",
  "tools",
  "control",
  "toast",
  "warned",
] as const;
/** Everything words are written in. */
const INKS = ["fg", "text", "soft", "notice", "accent"] as const;
const COLLECTIONS = ["blue", "green", "olive", "pink", "violet"] as const;

/** Every other file that says how the app looks. */
const sources = Object.entries(
  import.meta.glob<string>("../src/**/*.{css,ts}", {
    eager: true,
    import: "default",
    query: "?raw",
  })
)
  .filter(([path]) => !path.endsWith("/appearance/themes.css"))
  .map(([path, source]) => ({ path, source }));

/** Every percentage that the app gives a class like this one. */
const percents = (pattern: RegExp) => {
  const found = sources.flatMap(({ source }) =>
    Array.from(source.matchAll(pattern), ({ groups }) =>
      Number(groups?.percent)
    )
  );
  expect(found).not.toEqual([]);
  return [...new Set(found)];
};

/**
 * A color of its own: in digits, by a function of CSS, or by a name of
 * Tailwind, whose palette this app does not have.
 */
const FIXED = [
  /(?<=["'`[(_:,\s])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w/-])/giu,
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gu,
  /-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d+)\b/gu,
  /\b(?:fill|stroke|color|background|backgroundColor)"?: "(?:white|black|red|orange|yellow|green|blue|gray|brown|pink|purple)"/gu,
];

test("no other file of the app names a color", () => {
  // Every theme would show it, and no check would see it. Use a utility of
  // `styles.css`, or add a variable to `appearance/themes.css`.
  const fixed = sources.flatMap(({ path, source }) =>
    FIXED.flatMap((pattern) =>
      Array.from(source.matchAll(pattern), ([color]) => `${path}: ${color}`)
    )
  );
  expect(fixed).toEqual([]);
});

describe.each(
  THEMES.flatMap((theme) => DROPS.map((drop) => ({ drop, theme })))
)("$theme with $drop", (chosen) => {
  const inForce = variablesOf(themes, chosen);
  const color = (name: string) => colorOf(`var(--${name})`, inForce);
  /** Every pair that is harder to tell apart than this. */
  const below = (
    least: number,
    names: readonly string[],
    surfaces: readonly string[] = SURFACES
  ) =>
    names.flatMap((name) =>
      surfaces
        .map((surface) => ({
          pair: `${name} on ${surface}`,
          ratio: contrast(color(name), color(surface)),
        }))
        .filter(({ ratio }) => ratio < least)
    );

  it("can be read on every surface, in every color of words", () => {
    expect(below(WORDS, INKS)).toEqual([]);
    expect(below(WORDS, ["toast-text"], ["toast"])).toEqual([]);
    // What a camera reads from another screen.
    expect(below(WORDS, ["bg"], ["fg"])).toEqual([]);
  });

  it("can be read where text is selected or matches a search", () => {
    // Always in the strongest color. See `::selection`.
    const unread = SURFACES.map((surface) => ({
      ratio: contrast(color("fg"), over(color("marked"), color(surface))),
      surface,
    })).filter(({ ratio }) => ratio < WORDS);
    expect(unread).toEqual([]);
  });

  it("shows its actions, the focus and the choice made", () => {
    expect(below(WORDS, ["on"], ["solid"])).toEqual([]);
    expect(below(SIGNS, ["solid", "accent"])).toEqual([]);
    // Around the text being read, where the whole ring would be too much.
    for (const percent of percents(/border-accent\/(?<percent>\d+)/gu)) {
      const line = over(color("accent"), color("bg"), percent / 100);
      expect(contrast(line, color("bg"))).toBeGreaterThan(SIGNS);
    }
  });

  it("can be read while a button waits for its answer", () => {
    const faintness = percents(/disabled:opacity-(?<percent>\d+)/gu);
    const faint = (name: string, surface: Color, percent: number) =>
      over(color(name), surface, percent / 100);
    const unread = faintness.flatMap((percent) =>
      (["bg", "panel"] as const).flatMap((behind) =>
        (
          [
            ["on", "solid"],
            ["fg", "control"],
          ] as const
        )
          .map(([ink, button]) => ({
            pair: `${ink} on ${button} at ${percent}% over ${behind}`,
            ratio: contrast(
              faint(ink, color(behind), percent),
              faint(button, color(behind), percent)
            ),
          }))
          .filter(({ ratio }) => ratio < WORDS)
      )
    );
    expect(unread).toEqual([]);
  });

  it("keeps every Collection visible, and apart from the actions", () => {
    const names = COLLECTIONS.map((name) => `collection-${name}`);
    expect(below(SIGNS, names)).toEqual([]);
    const close = names.flatMap((name) =>
      ["solid", "accent"]
        .map((action) => ({
          distance: apart(color(name), color(action)),
          pair: `${name} and ${action}`,
        }))
        .filter(({ distance }) => distance < DISTINCT)
    );
    expect(close).toEqual([]);
  });

  it("can be read on a card in the color of its Collection", () => {
    // See `paper-*` in `styles.css`.
    const [share] = percents(/--paper: color-mix\([^%]*?(?<percent>\d+)%/gu);
    const unread = COLLECTIONS.flatMap((name) => {
      const paper = colorOf(
        `color-mix(in oklab, var(--collection-${name}) ${share}%, var(--panel))`,
        inForce
      );
      return [...INKS, `collection-${name}`]
        .map((ink) => ({
          pair: `${ink} on paper-${name}`,
          ratio: contrast(color(ink), paper),
        }))
        .filter(({ ratio }) => ratio < WORDS);
    });
    expect(unread).toEqual([]);
  });

  it("paints Pingo in the same tones as his package", () => {
    const painted = Object.entries(variables).map(([tone, variable]) => [
      tone,
      inForce[variable],
    ]);
    expect(Object.fromEntries(painted)).toEqual(drops[chosen.drop]);
  });
});
