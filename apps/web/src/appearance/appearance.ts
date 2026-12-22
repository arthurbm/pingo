/**
 * How Pingo looks in this browser. It is not personal data, so it outlives a
 * sign-out, and the sign-in screens keep it. A work browser keeps nothing.
 *
 * `first-paint.ts` runs this alone before the page is drawn. Keep it small and
 * without imports.
 */

const KEY = "pingo-appearance";

export const themes = ["mel", "grafite"] as const;
export type Theme = (typeof themes)[number];

/** As `drops` in `@pingo/mascot`. */
export const drops = [
  "orange",
  "cream",
  "sun",
  "guava",
  "mint",
  "sky",
] as const;
export type Drop = (typeof drops)[number];

export interface Appearance {
  readonly drop: Drop;
  readonly theme: Theme;
}

interface Kept {
  readonly drops: Readonly<Record<Theme, Drop>>;
  readonly theme: Theme;
}

const FIRST: Kept = {
  drops: { grafite: "cream", mel: "orange" },
  theme: "mel",
};

/** Where storage is blocked, what was chosen since the page opened. */
let unkept: Kept | undefined;

const known = <T extends string>(all: readonly T[], value: unknown, first: T) =>
  all.find((each) => each === value) ?? first;

const read = (): Kept => {
  if (unkept) {
    return unkept;
  }
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      drops: {
        grafite: known(drops, kept?.drops?.grafite, FIRST.drops.grafite),
        mel: known(drops, kept?.drops?.mel, FIRST.drops.mel),
      },
      theme: known(themes, kept?.theme, FIRST.theme),
    };
  } catch {
    // Blocked, or written by something else.
    return FIRST;
  }
};

const current = (): Appearance => {
  const { drops: chosen, theme } = read();
  return { drop: chosen[theme], theme };
};

/** What installs the app, with the color it shows while it opens. */
const manifestOf = (theme: Theme) =>
  theme === "mel" ? "/manifest.webmanifest" : `/manifest-${theme}.webmanifest`;

/** What the phone draws around the page: its bar, and later its splash. */
const paintAround = (page: HTMLElement, theme: Theme) => {
  document
    .querySelector("meta[name=theme-color]")
    ?.setAttribute(
      "content",
      getComputedStyle(page).getPropertyValue("--bg").trim()
    );
  // Only a personal browser has it. See `offline-shell.ts`.
  document
    .querySelector("link[rel=manifest]")
    ?.setAttribute("href", manifestOf(theme));
};

/** Gives the page the colors chosen. They all follow from two attributes. */
const paint = () => {
  const page = document.documentElement;
  const { drop, theme } = current();
  if (page.dataset.drop !== drop || page.dataset.theme !== theme) {
    Object.assign(page.dataset, { drop, theme });
    paintAround(page, theme);
  }
};

const keep = (kept: Kept) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
    unkept = undefined;
  } catch {
    unkept = kept;
  }
};

export const appearance = {
  choose: ({ drop, theme }: Partial<Appearance>) => {
    const kept = read();
    const chosen = theme ?? kept.theme;
    keep({
      drops: { ...kept.drops, ...(drop && { [chosen]: drop }) },
      theme: chosen,
    });
    paint();
  },
  current,
  /** The drop each theme comes back with. */
  drops: () => read().drops,
  /** Another window of this browser may choose too. */
  follow: () => {
    addEventListener("storage", ({ key }) => {
      if (key === KEY) {
        paint();
      }
    });
  },
  /** For a browser that may keep nothing. */
  forget: () => {
    unkept = undefined;
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Then nothing was kept.
    }
    paint();
  },
  /** Where the browser finds how to install the app. */
  manifest: () => manifestOf(current().theme),
  paint,
};
