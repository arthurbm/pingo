import { env } from "cloudflare:workers";
import type { NoteText } from "@pingo/domain";
import { WriteRefused } from "@pingo/domain";
import { Effect, Schema } from "effect";
import type { SqlClient } from "effect/sql";

const DAY = 24 * 60 * 60 * 1000;
const encoder = new TextEncoder();

const Counts = Schema.Struct({
  bytes: Schema.Number,
  notes: Schema.Number,
  /** Saves of `day`. */
  saves: Schema.Number,
});
const decodeCounts = Schema.decodeUnknownSync(Schema.Tuple([Counts]));

/** What a person has, and how often they saved on a day that starts at 0:00 UTC. */
export interface Usage extends Readonly<typeof Counts.Type> {
  readonly day: number;
}

export const bytesOf = ({ body, title }: NoteText) =>
  encoder.encode(body).length + encoder.encode(title).length;

const refuse = (_tag: "Full" | "Paused") =>
  Effect.fail(new WriteRefused({ reason: { _tag } }));

/**
 * Counts what a person uses. The count of a day travels in the **Note** that
 * each save writes anyway, because a row of its own would make every save
 * dearer. An object that wakes reads all of them once, then counts in memory.
 */
export const makeUsage = (sql: SqlClient.SqlClient) => {
  let known: Usage | undefined;
  return {
    /** What it will be after a save. It fails if that is over a limit. */
    after: Effect.fn("usage.after")(function* (
      before: NoteText | undefined,
      after: NoteText,
      now: number
    ) {
      const day = Math.floor(now / DAY);
      if (known?.day !== day) {
        const [counts] = decodeCounts(
          yield* sql`SELECT COUNT(*) AS notes,
              COALESCE(SUM(octet_length(title) + octet_length(body)), 0)
                AS bytes,
              COALESCE(MAX(day_saves) FILTER (WHERE saved_day = ${day}), 0)
                AS saves
            FROM notes`
        );
        known = { ...counts, day };
      }
      const sameText =
        before?.body === after.body && before.title === after.title;
      const grown = bytesOf(after) - (before ? bytesOf(before) : 0);
      const next = {
        bytes: known.bytes + grown,
        day,
        notes: known.notes + (before ? 0 : 1),
        saves: known.saves + 1,
      };
      // Taking a note away from work never waits.
      if (next.saves > env.LIMITS.person.savesPerDay && !sameText) {
        return yield* refuse("Paused");
      }
      if (
        (!before && next.notes > env.LIMITS.person.notes) ||
        (grown > 0 && next.bytes > env.LIMITS.person.textBytes)
      ) {
        return yield* refuse("Full");
      }
      return next;
    }),
    /** These are erased for good, and leave room for others. */
    release: (texts: readonly NoteText[]) =>
      Effect.sync(() => {
        for (const text of known ? texts : []) {
          known = known && {
            ...known,
            bytes: known.bytes - bytesOf(text),
            notes: known.notes - 1,
          };
        }
      }),
    /** A save failed halfway, so nobody knows. */
    forget: Effect.sync(() => {
      known = undefined;
    }),
    /** The save is written. */
    keep: (usage: Usage) =>
      Effect.sync(() => {
        known = usage;
      }),
  };
};
