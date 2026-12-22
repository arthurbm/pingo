/**
 * Reads the themes as a browser would, without one: the variables of each
 * theme and drop, `var()`, `color-mix()` and transparency.
 */

/** Red, green and blue in sRGB, then opacity. All from 0 to 1. */
export type Color = readonly [number, number, number, number];

const linear = (c: number) =>
  c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const encoded = (c: number) =>
  c <= 0.003_130_8 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

type Triple = readonly [number, number, number];
const times = (rows: readonly Triple[], [x, y, z]: Triple) =>
  rows.map(([a, b, c]) => a * x + b * y + c * z) as unknown as Triple;

/** From https://bottosson.github.io/posts/oklab/. */
const TO_CONES: readonly Triple[] = [
  [0.412_221_470_8, 0.536_332_536_3, 0.051_445_992_9],
  [0.211_903_498_2, 0.680_699_545_1, 0.107_396_956_6],
  [0.088_302_461_9, 0.281_718_837_6, 0.629_978_700_5],
];
const TO_LAB: readonly Triple[] = [
  [0.210_454_255_3, 0.793_617_785, -0.004_072_046_8],
  [1.977_998_495_1, -2.428_592_205, 0.450_593_709_9],
  [0.025_904_037_1, 0.782_771_766_2, -0.808_675_766],
];
const FROM_LAB: readonly Triple[] = [
  [1, 0.396_337_777_4, 0.215_803_757_3],
  [1, -0.105_561_345_8, -0.063_854_172_8],
  [1, -0.089_484_177_5, -1.291_485_548],
];
const FROM_CONES: readonly Triple[] = [
  [4.076_741_662_1, -3.307_711_591_3, 0.230_969_929_2],
  [-1.268_438_004_6, 2.609_757_401_1, -0.341_319_396_5],
  [-0.004_196_086_3, -0.703_418_614_7, 1.707_614_701],
];

const each = (color: Triple, change: (value: number) => number) =>
  color.map(change) as unknown as Triple;

const oklab = ([r, g, b]: Color): Triple =>
  times(TO_LAB, each(times(TO_CONES, each([r, g, b], linear)), Math.cbrt));

const fromOklab = (lab: Triple): Triple =>
  each(
    times(
      FROM_CONES,
      each(times(FROM_LAB, lab), (value) => value ** 3)
    ),
    (value) => Math.min(1, Math.max(0, encoded(Math.max(0, value))))
  );

/** How far apart two colors look. A person starts to see it near 0.02. */
export const apart = (one: Color, other: Color) => {
  const [a, b] = [oklab(one), oklab(other)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

/** What one color looks like over another. */
export const over = (top: Color, below: Color, opacity = top[3]): Color => {
  const at = (index: 0 | 1 | 2) =>
    top[index] * opacity + below[index] * (1 - opacity);
  return [at(0), at(1), at(2), 1];
};

const luminance = ([r, g, b]: Color) =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** From https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio. */
export const contrast = (one: Color, other: Color) => {
  const [a, b] = [luminance(one), luminance(other)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const HEX = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/iu;
const MIX =
  /^color-mix\(\s*in (?<space>oklab|srgb),\s*(?<first>.+?)\s+(?<share>[\d.]+)%,\s*(?<second>.+)\)$/su;
const VARIABLE = /^var\((?<name>--[\w-]+)\)$/u;

export type Variables = Readonly<Record<string, string>>;

/** The color a CSS value stands for, given the variables in force. */
export const colorOf = (value: string, variables: Variables): Color => {
  const name = VARIABLE.exec(value)?.groups?.name;
  if (name) {
    const found = variables[name];
    if (found === undefined) {
      throw new Error(`No theme sets ${name}`);
    }
    return colorOf(found, variables);
  }
  if (HEX.test(value)) {
    const digits = value.slice(1);
    const full =
      digits.length < 6
        ? digits.replaceAll(/./gu, (digit) => digit + digit)
        : digits;
    const at = (index: number) =>
      Number.parseInt(full.slice(index * 2, index * 2 + 2) || "ff", 16) / 255;
    return [at(0), at(1), at(2), at(3)];
  }
  const mix = MIX.exec(value)?.groups;
  if (!mix) {
    throw new Error(`Cannot read the color ${value}`);
  }
  const { first = "", second = "", space } = mix;
  const share = Number(mix.share) / 100;
  const color = colorOf(first, variables);
  if (second === "transparent") {
    return [color[0], color[1], color[2], color[3] * share];
  }
  const other = colorOf(second, variables);
  if (space === "srgb") {
    return over(color, other, share);
  }
  const [a, b] = [oklab(color), oklab(other)];
  const between = (index: 0 | 1 | 2) =>
    a[index] * share + b[index] * (1 - share);
  return [...fromOklab([between(0), between(1), between(2)]), 1];
};

const COMMENT = /\/\*.*?\*\//gsu;
const COLON = /:(?<value>.*)/su;
const RULE = /(?<selectors>[^{}]+)\{(?<body>[^{}]*)\}/gu;
const ATTRIBUTE = /\[data-(?<name>theme|drop)="(?<value>[^"]+)"\]/gu;

/**
 * The variables in force on an element with this theme and this drop. Every
 * rule may only select by those two, so a longer selector wins.
 */
export const variablesOf = (
  css: string,
  wanted: { readonly drop: string; readonly theme: string }
): Variables => {
  const found: { rank: number; set: [string, string][] }[] = [];
  for (const { groups } of css.replaceAll(COMMENT, "").matchAll(RULE)) {
    const { body = "", selectors = "" } = groups ?? {};
    for (const selector of selectors.split(",")) {
      const parts = [...selector.matchAll(ATTRIBUTE)];
      const rest = selector.replaceAll(ATTRIBUTE, "").trim();
      if (rest !== "" && rest !== "[data-theme]") {
        throw new Error(`The themes select by something else: ${selector}`);
      }
      const applies = parts.every(
        (part) =>
          wanted[part.groups?.name as "drop" | "theme"] === part.groups?.value
      );
      if (applies) {
        found.push({
          rank: parts.length,
          set: body
            .split(";")
            .map((line) => line.split(COLON))
            .filter(([name]) => name?.trim().startsWith("--"))
            .map(([name = "", value = ""]) => [name.trim(), value.trim()]),
        });
      }
    }
  }
  return Object.fromEntries(
    found.sort((a, b) => a.rank - b.rank).flatMap(({ set }) => set)
  );
};
