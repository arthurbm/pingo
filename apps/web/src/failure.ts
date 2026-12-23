import { TooManyAttempts } from "@pingo/domain";
import type { CollectionFailure } from "./notes/note-sync.ts";
import { text, waitOf } from "./text.ts";

/**
 * Why something the person asked for did not happen, in words. A limit says how
 * long it lasts, and is never taken for a lost connection.
 */
export const whyNot = (error: unknown): string =>
  error instanceof TooManyAttempts
    ? text.tooMany(waitOf(error.seconds))
    : text.failed;

/** Why there is no new **Collection**, in words. */
export const collectionFailure = (why: CollectionFailure): string => {
  if (typeof why === "number") {
    return text.tooMany(waitOf(why));
  }
  return why === "Full" ? text.collectionsFull : text.failed;
};
