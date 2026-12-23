import type { PinPlace } from "@pingo/domain";
import { NoteId, placePin } from "@pingo/domain";
import { Effect, Schema } from "effect";
import type { SqlClient } from "effect/sql";

const Row = Schema.Struct({
  notes: Schema.fromJsonString(Schema.Array(NoteId)),
  revision: Schema.Number,
});
/** Every pinned **Note** in order, whoever may see it. */
export type PinOrder = typeof Row.Type;
const decodeRows = Schema.decodeUnknownSync(Schema.Array(Row));
const encodeNotes = Schema.encodeSync(Row.fields.notes);

const none: PinOrder = { notes: [], revision: 0 };

/**
 * The one order of the pinned **Notes**. It is a single row, so that any change
 * writes one, and whoever reads it gets a whole order.
 */
export const makePins = (sql: SqlClient.SqlClient) => {
  const read = Effect.map(
    sql`SELECT notes, revision FROM pins`,
    (rows) => decodeRows(rows)[0] ?? none
  );
  const keep = Effect.fnUntraced(function* (
    before: PinOrder,
    notes: readonly string[]
  ) {
    if (notes.join() === before.notes.join()) {
      return before;
    }
    const revision = before.revision + 1;
    yield* sql`INSERT OR REPLACE INTO pins (id, notes, revision)
      VALUES (1, ${encodeNotes(notes)}, ${revision})`;
    return { notes, revision };
  });
  return {
    place: (id: string, place: PinPlace) =>
      Effect.flatMap(read, (order) =>
        keep(order, placePin(order.notes, id, place))
      ),
    read,
    remove: (id: string) =>
      Effect.flatMap(read, (order) =>
        keep(
          order,
          order.notes.filter((other) => other !== id)
        )
      ),
  };
};
