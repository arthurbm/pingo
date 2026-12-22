import { APP_ADDRESS } from "../../domain.ts";

/** Something Pingo almost had. */
export interface Dropped {
  readonly name: string;
  readonly stayed: string;
  readonly why: string;
}

/** A decision of the code worth reading. */
export interface Inside {
  readonly link?: { readonly href: string; readonly text: string };
  readonly name: string;
  readonly text: string;
}

/**
 * Everything the page says in one language. In a giant word, "ı" is where the
 * dot is missing, and each entry of `lines` is a line on a narrow screen.
 */
export interface Story {
  readonly dropped: {
    readonly items: readonly Dropped[];
    readonly say: string;
    readonly stayed: string;
    readonly word: Word;
  };
  readonly flight: {
    readonly carry: string;
    readonly delivered: string;
    readonly field: string;
    readonly identical: {
      readonly say: string;
      readonly sheets: readonly [string, string, string];
      readonly text: string;
    };
    readonly privacy: string;
    readonly say: string;
    readonly there: Word;
    /** Beside the field, once the page can answer. */
    readonly try: string;
    readonly word: Word;
  };
  readonly folder: "en" | "pt";
  readonly footer: {
    readonly code: string;
    readonly privacy: string;
    readonly terms: string;
  };
  readonly go: {
    readonly closed: { readonly button: string; readonly text: string };
    readonly open: { readonly button: string; readonly text: string };
    readonly say: string;
    readonly soon: string;
    readonly word: Word;
  };
  readonly idea: {
    readonly caught: string;
    readonly fading: {
      readonly say: string;
      readonly steps: readonly {
        readonly text: string;
        readonly when: string;
      }[];
      readonly text: readonly string[];
    };
    /** The walk, then what is left of it. */
    readonly say: readonly [string, string];
    readonly text: string;
    readonly word: Word;
  };
  readonly insist: {
    readonly say: string;
    readonly text: string;
    readonly tidying: {
      readonly folders: readonly string[];
      readonly say: string;
      readonly text: readonly string[];
    };
    readonly word: Word;
  };
  readonly lost: {
    readonly back: string;
    readonly say: string;
    readonly title: string;
    readonly word: Word;
  };
  readonly meta: { readonly description: string; readonly title: string };
  readonly name: {
    readonly inside: {
      readonly items: readonly Inside[];
      readonly say: string;
    };
    readonly maker: {
      readonly after: string;
      readonly before: string;
      readonly name: string;
    };
    readonly say: string;
    readonly word: Word;
  };
  /** The idea that travels through the whole page. */
  readonly note: string;
  readonly off: {
    readonly day: readonly {
      readonly at?: string;
      readonly text: string;
    }[];
    readonly dayLabel: string;
    readonly meet: string;
    readonly noSignal: string;
    readonly say: string;
    readonly text: string;
    readonly word: Word;
  };
  /** Other people's notes, never real ones. */
  readonly pile: {
    readonly copied: string;
    readonly find: {
      readonly key: string;
      readonly say: string;
      readonly text: readonly string[];
      readonly typed: string;
    };
    readonly notes: readonly string[];
    readonly say: string;
    readonly text: string;
    readonly word: Word;
  };
  /** The words of what only happens while the page moves. */
  readonly play: {
    /** Every giant word of the page, for Pingo to complete once more. */
    readonly echo: readonly (readonly string[])[];
    /** Short things he says. They decorate, and nobody has to read them. */
    readonly lines: {
      readonly day: string;
      readonly dig: string;
      readonly dodge: string;
      readonly find: string;
      readonly folders: string;
      readonly go: string;
      readonly here: string;
      readonly home: string;
      readonly inside: string;
      readonly kept: string;
      readonly lost: string;
      readonly name: string;
      readonly place: string;
      readonly same: string;
    };
    readonly pause: string;
    /** The same as poking him, for whoever has no pointer. */
    readonly recolor: string;
    readonly resume: string;
    /** How he keeps a secret: with a finger, looking away, asleep. */
    readonly secrets: readonly [string, string, string];
  };
  readonly skip: string;
  readonly tag: "en" | "pt-BR";
  readonly work: {
    readonly allowed: readonly [string, string];
    readonly choice: string;
    readonly home: { readonly label: string; readonly say: string };
    readonly job: { readonly label: string; readonly say: string };
    readonly place: {
      readonly honest: string;
      readonly link: string;
      readonly say: string;
      readonly text: readonly string[];
    };
    readonly privateNote: string;
    readonly word: { readonly hidden: string; readonly seen: Word };
  };
}

export interface Word {
  readonly lines: readonly string[];
  readonly says: string;
}

/** Where every link outside the page goes. */
export const links = {
  app: APP_ADDRESS,
  code: "https://github.com/arthurbm/pingo",
  maker: "https://github.com/arthurbm",
} as const;

const DECISIONS = `${links.code}/blob/main/docs/adr`;

export const decisions = {
  durableObjects: `${DECISIONS}/0001-cloudflare-durable-object-sqlite.md`,
  search: `${DECISIONS}/0008-search-in-the-page.md`,
} as const;
