/*
 * How the body of a **Note** is drawn to read: in blocks, so that a long one
 * does not stop the page, and with its links and code told apart. Every
 * character is in exactly one block and one piece, marks included, so what is
 * on screen is always the text as it was written.
 */

export interface Block {
  /** Fenced code, with its fences. */
  readonly code: boolean;
  /** Whether it ends in the middle of a word, which has no space for so long. */
  readonly cut: boolean;
  /** Whether it opens and closes the fenced code it belongs to. */
  readonly first: boolean;
  readonly last: boolean;
  readonly text: string;
}

/** A text up to this long is one block, as nobody notices the time it takes. */
const ORDINARY = 8000;
/** Blocks end at the last line within this. */
const BLOCK = 4000;
/**
 * A paragraph longer than this, about ten minutes of dictation, breaks between
 * two sentences. There one line ends early, and the text is still the same.
 */
const LONGEST = 12_000;

const SENTENCE = /^[\s\S]*[.!?…]\s+/u;
const SPACES = /^[\s\S]*\s/u;
const FENCE = /^ {0,3}(?<marks>`{3,}|~{3,})(?<info>[^\n]*)$/gmu;
const HIGH_SURROGATE = /[\uD800-\uDBFF]$/u;

/** How much of a text the next block takes. */
const nextIn = (text: string) => {
  const line = text.lastIndexOf("\n", BLOCK - 1);
  const end = line < 0 ? text.indexOf("\n") : line;
  if (end >= 0 && end < LONGEST) {
    return { cut: false, size: end + 1 };
  }
  if (text.length <= LONGEST) {
    return { cut: false, size: text.length };
  }
  const most = text.slice(0, LONGEST);
  const [whole] = SENTENCE.exec(most) ?? SPACES.exec(most) ?? [];
  if (whole) {
    return { cut: false, size: whole.length };
  }
  // Never between the halves of one character.
  return { cut: true, size: LONGEST - (HIGH_SURROGATE.test(most) ? 1 : 0) };
};

const split = (text: string, code: boolean): readonly Block[] => {
  const blocks: Block[] = [];
  let from = 0;
  do {
    const rest = text.length - from;
    const { cut, size } =
      rest <= ORDINARY
        ? { cut: false, size: rest }
        : nextIn(text.slice(from, from + LONGEST + 1));
    blocks.push({
      code,
      cut,
      first: from === 0,
      last: from + size >= text.length,
      text: text.slice(from, from + size),
    });
    from += size;
  } while (from < text.length);
  return blocks;
};

/** Where fenced code starts and ends. A fence that nothing closes is text. */
const fencedIn = (text: string) => {
  const found: { readonly from: number; readonly to: number }[] = [];
  let open: { readonly from: number; readonly marks: string } | undefined;
  for (const { groups = {}, index, 0: line } of text.matchAll(FENCE)) {
    const { info = "", marks = "" } = groups;
    if (!open) {
      if (!info.includes("`")) {
        open = { from: index, marks };
      }
    } else if (marks.startsWith(open.marks) && info.trim() === "") {
      // The end of its line belongs to it.
      found.push({ from: open.from, to: index + line.length + 1 });
      open = undefined;
    }
  }
  return found;
};

export const blocksOf = (body: string): readonly Block[] => {
  const blocks: Block[] = [];
  let from = 0;
  for (const code of fencedIn(body)) {
    if (code.from > from) {
      blocks.push(...split(body.slice(from, code.from), false));
    }
    blocks.push(...split(body.slice(code.from, code.to), true));
    from = Math.min(code.to, body.length);
  }
  return from < body.length || blocks.length === 0
    ? [...blocks, ...split(body.slice(from), false)]
    : blocks;
};

/** Blocks that follow each other, enough of them to be worth leaving out. */
export interface Sheet {
  readonly blocks: readonly Block[];
  /** Of its text. */
  readonly length: number;
}

/** A text with a hundred bits of code should not be a hundred things to skip. */
export const sheetsOf = (body: string): readonly Sheet[] => {
  const sheets: Sheet[] = [];
  let blocks: Block[] = [];
  let length = 0;
  for (const block of blocksOf(body)) {
    blocks.push(block);
    length += block.text.length;
    if (length >= BLOCK / 2) {
      sheets.push({ blocks, length });
      blocks = [];
      length = 0;
    }
  }
  return blocks.length > 0 ? [...sheets, { blocks, length }] : sheets;
};

export interface Piece {
  /** Where a link leads. */
  readonly href?: string;
  readonly kind: "code" | "link" | "plain";
  readonly text: string;
}

const MARKS =
  /(?<code>(?<!`)(?<ticks>`+)(?!`)[^\n]*?[^`\n]\k<ticks>(?!`))|(?<![\p{L}\p{N}])(?:https?:\/\/|mailto:)[^\s<>"“”`]+/giu;
const TRAILING = /[.,;:!?…*'’]$/u;
const PAIRS: Partial<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };

const count = (text: string, sign: string) => text.split(sign).length - 1;

/** The punctuation of the sentence is not part of an address. */
const addressIn = (found: string) => {
  let end = found.length;
  /** How many of each sign close nothing that the address opened. */
  const loose = new Map<string, number>();
  while (end > 0) {
    const last = found.charAt(end - 1);
    const opens = PAIRS[last];
    if (opens) {
      const left = loose.get(last) ?? count(found, last) - count(found, opens);
      if (left <= 0) {
        break;
      }
      loose.set(last, left - 1);
    } else if (!TRAILING.test(last)) {
      break;
    }
    end -= 1;
  }
  return found.slice(0, end);
};

/** Where it leads, if that is somewhere a link may lead. */
const targetOf = (address: string) => {
  const url = URL.canParse(address) ? new URL(address) : undefined;
  const isWeb = url?.protocol === "http:" || url?.protocol === "https:";
  const isMail = url?.protocol === "mailto:" && url.pathname.includes("@");
  return isWeb || isMail ? url?.href : undefined;
};

/** The pieces of a block that is not fenced code. */
export const piecesOf = (text: string, cut = false): readonly Piece[] => {
  const pieces: Piece[] = [];
  let from = 0;
  const add = (to: number, piece?: Omit<Piece, "text">) => {
    if (to > from) {
      pieces.push({ kind: "plain", ...piece, text: text.slice(from, to) });
      from = to;
    }
  };
  for (const { groups, index, 0: found } of text.matchAll(MARKS)) {
    if (groups?.code) {
      add(index);
      add(index + found.length, { kind: "code" });
      continue;
    }
    const address = addressIn(found);
    const href = targetOf(address);
    // The rest of a cut address is in the next block.
    if (href && !(cut && index + found.length === text.length)) {
      add(index);
      add(index + address.length, { href, kind: "link" });
    }
  }
  add(text.length);
  return pieces;
};
