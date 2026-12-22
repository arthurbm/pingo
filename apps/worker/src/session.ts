import { Schema } from "effect";

/**
 * A **Session** is named by the hash of its browser's own credential, plus a
 * mark for a work browser. The mark is part of the name, so it reaches every
 * place that decides about a **Session**. A browser that is used in both ways
 * is two **Sessions** that share no permission, and neither becomes the other.
 */
export const Session = Schema.String.pipe(Schema.brand("Session"));
export type Session = typeof Session.Type;

const MARK = "restricted-";

/** Google vouched for the person who uses this browser. */
export const personalSession = (browserHash: string): Session =>
  Session.make(browserHash);

/** Nobody said who uses it. */
export const workSession = (browserHash: string): Session =>
  Session.make(`${MARK}${browserHash}`);

/** Whether it can only ever be a **Restricted Session**. */
export const isRestricted = (session: Session): boolean =>
  session.startsWith(MARK);
