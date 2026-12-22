/** The CSS variable of each tone of the drop. */
export const variables = {
  base: "--drop",
  blush: "--drop-blush",
  edge: "--drop-edge",
  gleam: "--drop-gleam",
  glint: "--drop-glint",
  ink: "--drop-ink",
  mitten: "--drop-mitten",
  shade: "--drop-shade",
  shine: "--drop-shine",
  top: "--drop-top",
} as const;

type Tone = keyof typeof variables;

/** The paint of one Pingo. Everything about him is one of these. */
export type Tones = Readonly<Record<Tone, string>>;

/** His own color, for a page that chose none. */
export const orange: Tones = {
  base: "#ff8b40",
  blush: "#ed5b30",
  edge: "#c75821",
  gleam: "#ffe7ba",
  glint: "#ffd28c",
  ink: "#49200f",
  mitten: "#ff9a49",
  shade: "#f36b2c",
  shine: "#ffcf8e",
  top: "#ffae57",
};

const tones = Object.keys(variables) as Tone[];

/** A tone as a color in CSS or in a drawing. It follows the page. */
export const toneOf = (tone: Tone) =>
  `var(${variables[tone]}, ${orange[tone]})`;

/** Gives an element, and all in it, these tones instead of the page's. */
export const dye = (element: HTMLElement, colors: Partial<Tones>) => {
  for (const tone of tones) {
    const color = colors[tone];
    if (color !== undefined) {
      element.style.setProperty(variables[tone], color);
    }
  }
};

/** The tones in force where he is drawn. Read them again when they change. */
export const readTones = (element: Element): Tones => {
  const style = getComputedStyle(element);
  return Object.fromEntries(
    tones.map((tone) => [
      tone,
      style.getPropertyValue(variables[tone]).trim() || orange[tone],
    ])
  ) as Record<Tone, string>;
};
