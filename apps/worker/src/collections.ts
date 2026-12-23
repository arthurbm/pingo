import { env } from "cloudflare:workers";
import type { CollectionChange, NewCollection } from "@pingo/domain";
import {
  Collection,
  CollectionGone,
  CollectionSymbol,
  CollectionsFull,
} from "@pingo/domain";
import { Clock, Context, Effect, Layer, Schema } from "effect";
import type { SqlError } from "effect/sql";
import { SqlClient } from "effect/sql";
import type { NoteAccess } from "./access.ts";
import { Grants } from "./grants.ts";

const { seenBy: _browsers, sharedUntil: _until, ...told } = Collection.fields;
const Row = Schema.Struct({
  ...told,
  favorite: Schema.BooleanFromBit,
  symbol: Schema.NullOr(CollectionSymbol),
});
const decodeRows = (rows: unknown) =>
  Schema.decodeUnknownSync(Schema.Array(Row))(rows).map(
    ({ favorite, symbol, ...collection }) => ({
      ...collection,
      ...(favorite ? { favorite } : {}),
      ...(symbol === null ? {} : { symbol }),
    })
  );

/** The owner's **Collections**, seen through what a **Session** may access. */
export class Collections extends Context.Service<
  Collections,
  {
    /** False when it says all of that already, as after a retry. */
    readonly change: (
      id: string,
      change: CollectionChange
    ) => Effect.Effect<boolean, CollectionGone | SqlError.SqlError>;
    /** False when it already exists, as after a retry. */
    readonly create: (
      id: string,
      collection: NewCollection
    ) => Effect.Effect<boolean, CollectionsFull | SqlError.SqlError>;
    readonly exist: (
      ids: readonly string[]
    ) => Effect.Effect<boolean, SqlError.SqlError>;
    /** Takes it off the list. `CollectionRemoval` deletes one. */
    readonly remove: (id: string) => Effect.Effect<void, SqlError.SqlError>;
    /** Reads them once, to tell each **Session** what it may know. */
    readonly seenBy: Effect.Effect<
      (access: NoteAccess) => readonly Collection[],
      SqlError.SqlError
    >;
  }
>()("pingo/Collections") {
  static readonly layer = Layer.effect(
    Collections,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      const grants = yield* Grants;
      /** The favorites first, each in the order they were created. */
      const all = Effect.map(
        sql`SELECT id, name, icon, symbol, color, favorite FROM collections
          ORDER BY favorite DESC, created_at, id`,
        decodeRows
      );
      return {
        change: Effect.fn("Collections.change")(function* (id, change) {
          const saved = (yield* all).find((known) => known.id === id);
          if (!saved) {
            return yield* new CollectionGone();
          }
          const before = { favorite: false, symbol: null, ...saved };
          const after = { ...before, ...change };
          const { color, favorite, icon, name, symbol } = after;
          if (
            color === before.color &&
            favorite === before.favorite &&
            icon === before.icon &&
            name === before.name &&
            symbol === before.symbol
          ) {
            return false;
          }
          yield* sql`UPDATE collections
            SET name = ${name}, icon = ${icon}, symbol = ${symbol},
              color = ${color}, favorite = ${favorite ? 1 : 0}
            WHERE id = ${id}`;
          return true;
        }, sql.withTransaction),
        create: Effect.fn("Collections.create")(function* (
          id,
          { color, icon, name, symbol = null }
        ) {
          const now = yield* Clock.currentTimeMillis;
          const known = yield* sql`SELECT id FROM collections`;
          if (known.some((collection) => collection.id === id)) {
            return false;
          }
          if (known.length >= env.LIMITS.person.collections) {
            return yield* new CollectionsFull();
          }
          yield* sql`INSERT INTO collections
            (id, name, icon, symbol, color, created_at)
            VALUES (${id}, ${name}, ${icon}, ${symbol}, ${color}, ${now})`;
          return true;
        }),
        exist: (ids) =>
          Effect.map(
            // As one value: a query takes a hundred, and there can be more.
            sql`SELECT id FROM collections WHERE id IN
              (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
            (rows) => rows.length === new Set(ids).size
          ),
        remove: (id) =>
          Effect.asVoid(sql`DELETE FROM collections WHERE id = ${id}`),
        seenBy: Effect.gen(function* () {
          const active = yield* grants.active;
          const shown = (yield* all).map((row) => {
            const seeing = active.filter(({ collections }) =>
              collections.includes(row.id)
            );
            return seeing.length === 0
              ? { ...row, sharedUntil: null }
              : {
                  ...row,
                  seenBy: seeing.map(({ name, system }) => ({ name, system })),
                  sharedUntil: Math.max(
                    ...seeing.map(({ expiresAt }) => expiresAt)
                  ),
                };
          });
          return (access) =>
            shown.flatMap((collection) => access.collection(collection) ?? []);
        }),
      };
    })
  );
}
