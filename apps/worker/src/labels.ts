import { env } from "cloudflare:workers";
import type { LabelRename } from "@pingo/domain";
import {
  LabelGone,
  LabelName,
  LabelTaken,
  labelKeyOf,
  MAX_LABELS,
  WriteRefused,
} from "@pingo/domain";
import { Effect, Schema } from "effect";
import type { SqlClient } from "effect/sql";

const Row = Schema.Struct({ id: Schema.String, name: LabelName });
type Label = typeof Row.Type;
const decodeRows = Schema.decodeUnknownSync(Schema.Array(Row));

/** The **Labels** there are. Their IDs never leave the server. */
export type LabelNames = ReadonlyMap<string, string>;

const byName = (a: string, b: string) =>
  a.localeCompare(b, "pt-BR") || (a < b ? -1 : 1);

/** In an order that says nothing but the names: not which one came first. */
export const sortedNames = (names: Iterable<string>): readonly string[] =>
  Array.from(names).sort(byName);

/** What `ids` are called. One that was deleted is not called anything. */
export const namesOf = (
  ids: readonly string[],
  known: LabelNames
): readonly string[] => sortedNames(ids.flatMap((id) => known.get(id) ?? []));

/** A **Label** that changed its name. */
export interface Renamed extends LabelRename {
  readonly id: string;
}

/**
 * The names of the **Labels**. Each **Note** keeps the IDs of its own, so a new
 * name or a deletion writes one row, however many notes have it.
 */
export const makeLabels = (sql: SqlClient.SqlClient) => {
  const all = Effect.map(
    sql`SELECT id, name FROM labels`,
    (rows): LabelNames =>
      new Map(decodeRows(rows).map(({ id, name }) => [id, name]))
  );
  const find = (known: LabelNames, name: string): Label | undefined => {
    const key = labelKeyOf(name);
    for (const [id, other] of known) {
      if (labelKeyOf(other) === key) {
        return { id, name: other };
      }
    }
  };
  const spell = (id: string, name: string) =>
    sql`UPDATE labels SET name = ${name} WHERE id = ${id}`;

  /**
   * The IDs of a **Note** after `add` and `remove`. A name that is new becomes a
   * **Label**.
   *
   * Whoever may not know of one gets the same as if there was none: it is called
   * as they wrote it from now on, and at the limit there is no room for it. So
   * nothing they are told now or later depends on whether it was there.
   */
  const change = Effect.fnUntraced(function* (
    ids: readonly string[],
    {
      add,
      remove,
    }: { readonly add: readonly string[]; readonly remove: readonly string[] },
    mayKnow: (id: string) => boolean
  ) {
    const known = new Map(yield* all);
    const renamed: Renamed[] = [];
    const removed = remove.map((name) => find(known, name)?.id);
    const next = new Set(
      ids.filter((id) => known.has(id) && !removed.includes(id))
    );
    for (const name of add) {
      const same = find(known, name);
      if (same && mayKnow(same.id)) {
        next.add(same.id);
        continue;
      }
      if (known.size >= env.LIMITS.person.labels) {
        return yield* new WriteRefused({ reason: { _tag: "LabelsFull" } });
      }
      if (!same) {
        const id = crypto.randomUUID();
        yield* sql`INSERT INTO labels (id, name) VALUES (${id}, ${name})`;
        known.set(id, name);
        next.add(id);
        continue;
      }
      if (same.name !== name) {
        yield* spell(same.id, name);
        known.set(same.id, name);
        renamed.push({ from: same.name, id: same.id, to: name });
      }
      next.add(same.id);
    }
    if (next.size > MAX_LABELS) {
      return yield* new WriteRefused({ reason: { _tag: "LabelsFull" } });
    }
    return { ids: [...next], known, renamed };
  });

  return {
    all,
    change,
    /** `undefined` if there is none, as after a retry. */
    remove: Effect.fnUntraced(function* (name: string) {
      const label = find(yield* all, name);
      if (label) {
        yield* sql`DELETE FROM labels WHERE id = ${label.id}`;
      }
      return label;
    }),
    /** `undefined` if it has that name already. */
    rename: Effect.fnUntraced(function* ({ from, to }: LabelRename) {
      const known = yield* all;
      const label = find(known, from);
      if (!label) {
        return yield* new LabelGone();
      }
      const taken = find(known, to);
      if (taken && taken.id !== label.id) {
        return yield* new LabelTaken();
      }
      if (label.name === to) {
        return;
      }
      yield* spell(label.id, to);
      return { from: label.name, id: label.id, to } satisfies Renamed;
    }),
  };
};
