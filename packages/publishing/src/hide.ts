/** Cloudflare's IDs have 32 digits, with dashes in a database or a version. */
const ID =
  /(?<![\da-f])(?:[\da-f]{32}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})(?![\da-f])/giu;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/giu;

/**
 * Takes out what the log of a public repository must not show. A commit has 40
 * digits and stays.
 */
export const hide = (text: string) =>
  text.replaceAll(ID, "<id>").replaceAll(EMAIL, "<email>");
