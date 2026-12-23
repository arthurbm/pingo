const HEADING = /^\s*#+\s+/u;
/** What some system takes for a place or a program, and not for a letter. */
const SEPARATORS = /[/\\|:]/gu;
const FORBIDDEN = /[<>"?*]/gu;
const WHITESPACE = /\s+/gu;
/** Letters nobody sees, but for the one that joins an emoji. */
const UNSEEN = /(?!\u200D)\p{C}/gu;
/** Windows drops them at the end. At the start they hide the file elsewhere. */
const EDGES = /^[. ]+|[. ]+$/gu;
/** Windows keeps these for devices, whatever comes after a dot. */
const RESERVED =
  /^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³]) *(?:\.|$)/iu;

/** Linux takes 255 bytes. The number and the ending need some of them. */
const MOST_BYTES = 200;
/** Windows counts the folders too, up to 260 letters in all. */
const MOST_LETTERS = 80;

const encoder = new TextEncoder();

const short = (name: string) => {
  const letters = new Intl.Segmenter();
  let kept = "";
  let count = 0;
  for (const { segment } of letters.segment(name)) {
    count += 1;
    if (
      count > MOST_LETTERS ||
      encoder.encode(kept + segment).length > MOST_BYTES
    ) {
      break;
    }
    kept += segment;
  }
  return kept;
};

/** A name for a file that every system takes. Empty if nothing is left of it. */
const nameFrom = (words: string) => {
  const name = short(
    words
      .slice(0, 1000)
      .normalize("NFC")
      .replace(HEADING, "")
      .replace(SEPARATORS, "-")
      .replace(WHITESPACE, " ")
      .replace(UNSEEN, "")
      .replace(FORBIDDEN, "")
      .replace(WHITESPACE, " ")
      .replace(EDGES, "")
  ).replace(EDGES, "");
  return RESERVED.test(name) ? `_${name}` : name;
};

/** Some systems take these for the same name. */
const keyOf = (path: string) => path.toUpperCase().toLowerCase();

/**
 * Gives each text a file of its own in a folder, named after the first of the
 * `words` that says something.
 */
export const fileNames = () => {
  const taken = new Set<string>();
  const last = new Map<string, number>();
  return (folder: string, words: readonly string[]): string => {
    const name = words.map(nameFrom).find((each) => each !== "") ?? "";
    const base = `${folder}/${name}`;
    let number = last.get(keyOf(base)) ?? 1;
    let path = number === 1 ? `${base}.md` : "";
    while (path === "" || taken.has(keyOf(path))) {
      number += 1;
      path = `${base} (${number}).md`;
    }
    last.set(keyOf(base), number);
    taken.add(keyOf(path));
    return path;
  };
};
