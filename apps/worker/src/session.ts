/**
 * A **Session** is named by the hash of its browser's own credential, plus a
 * mark when its login was an email PIN. The mark is part of the name, so it
 * reaches every place that decides about a **Session**, and one browser that
 * signs in both ways is two **Sessions** that share no permission.
 */
const MARK = "restricted-";

/** Whoever cannot say that Google vouched for them is restricted. */
export const sessionOf = (browserHash: string, signInMethod: string): string =>
  signInMethod === "google" ? browserHash : `${MARK}${browserHash}`;

/** Whether it can only ever be a **Restricted Session**. */
export const isRestricted = (session: string): boolean =>
  session.startsWith(MARK);
