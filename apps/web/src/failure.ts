import { TooManyAttempts } from "@pingo/domain";
import type { CollectionFailure } from "./notes/note-sync.ts";
import { text, waitOf } from "./text.ts";

/** The longest that a limit on requests to the API lasts. */
export const LIMIT_SECONDS = 60;

/**
 * Why something the person asked for did not happen, in words. A limit says how
 * long it lasts, and is never taken for a lost connection.
 */
export const whyNot = (error: unknown): string =>
  error instanceof TooManyAttempts
    ? text.tooMany(waitOf(error.seconds))
    : text.failed;

/** Why there is no new **Collection**. */
export const collectionFailure: Record<CollectionFailure, string> = {
  Failed: text.failed,
  Full: text.collectionsFull,
  Limited: text.tooMany(waitOf(LIMIT_SECONDS)),
};
