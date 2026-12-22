/**
 * What stands between words in ordinary writing. Any other sign is part of what
 * it touches: `C#`, `#123`, `a_b` and `@ana` are codes, and `node.js` is two
 * words.
 */
const BETWEEN = String.raw`\s.,;:!?…()\[\]{}"“”'‘’«»/\-–—*\x60`;
const TOKENS = new RegExp(`[^${BETWEEN}]+`, "gu");
const AROUND = new RegExp(`^[${BETWEEN}]+|[${BETWEEN}]+$`, "gu");
const SEPARATOR = new RegExp(`^[${BETWEEN}]?$`, "u");
const LETTERS = /^[\p{L}\p{M}]+$/u;

/** With fewer letters, everything is one mistake away from everything. */
export const SHORTEST = 3;

/** Every word, number and code of a text. */
export const tokensOf = (text: string): readonly string[] =>
  text.match(TOKENS) ?? [];

/** Without the punctuation around it. */
export const trimmed = (chunk: string) => chunk.replace(AROUND, "");

/** Whether it has only letters, and so is no number or code. */
export const isWritten = (token: string) => LETTERS.test(token);

/** Whether a mistake in it can be told from another word. */
export const isWord = (token: string) =>
  token.length >= SHORTEST && isWritten(token);

/** Whether this part of a text is a whole token. */
export const standsAlone = (text: string, start: number, end: number) =>
  SEPARATOR.test(text.charAt(start - 1)) && SEPARATOR.test(text.charAt(end));

/** Whether one wrong, missing or extra letter, or one swapped pair, is all. */
export const isOneAway = (a: string, b: string): boolean => {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1 || a === b) {
    return false;
  }
  let at = 0;
  while (at < short.length && short[at] === long[at]) {
    at += 1;
  }
  if (short.length < long.length) {
    return short.slice(at) === long.slice(at + 1);
  }
  return (
    short.slice(at + 1) === long.slice(at + 1) ||
    (short[at] === long[at + 1] &&
      short[at + 1] === long[at] &&
      short.slice(at + 2) === long.slice(at + 2))
  );
};
