const WHITESPACE = /\s+/gu;

/** The start of a text on one line. Never used for copying. */
export const preview = (body: string) =>
  body.slice(0, 400).replace(WHITESPACE, " ").trim();
