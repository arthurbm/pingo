import { NoteReceipt } from "@pingo/domain";
import { Schema } from "effect";
import type { Session } from "./session.ts";

/**
 * What a **Note** remembers of the changes made to it, so that repeating one
 * gives the same answer and changes nothing.
 *
 * A window waits for the answer to a save, a move and a change of **Labels** at
 * most, and only repeats those. So the last few of each browser are enough, no
 * matter how long it was away or how much others wrote meanwhile. They travel in
 * the row that the change writes anyway, and leave with it.
 */
export const Receipt = Schema.Struct({
  ...NoteReceipt.fields,
  operationId: Schema.String,
  session: Schema.String,
});
export type Receipt = typeof Receipt.Type;

/** Several windows of a browser can have the same **Note** open. */
const MOST_OF_ONE = 20;
/** Browsers whose last changes are remembered. */
const MOST_BROWSERS = 50;

export const Receipts = Schema.fromJsonString(Schema.Array(Receipt));

/** The oldest first. The browsers that changed it last are the ones that stay. */
export const withReceipt = (
  receipts: readonly Receipt[],
  receipt: Receipt & { readonly session: Session }
): readonly Receipt[] => {
  const count = new Map<string, number>();
  return [...receipts, receipt]
    .toReversed()
    .filter(({ session }) => {
      const later = count.get(session) ?? 0;
      if (later === 0 && count.size === MOST_BROWSERS) {
        return false;
      }
      count.set(session, later + 1);
      return later < MOST_OF_ONE;
    })
    .toReversed();
};
