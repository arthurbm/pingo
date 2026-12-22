import type {
  Collection,
  LifecycleState,
  Note,
  NoteStateChange,
  NotesToErase,
  NoteWrite,
  RefusalReason,
} from "@pingo/domain";
import {
  copyIdOf,
  isBlank,
  lifecycleOf,
  TRASH_MILLIS,
  WriteRefused,
} from "@pingo/domain";
import { Clock, Effect, Layer, Queue, Stream } from "effect";
import { TestClock } from "effect/testing";
import type { NoteRecord } from "#notes/note-record";
import { NoteStore } from "#notes/note-store";
import { NoteSync } from "#notes/note-sync";
import type { NoteEvent } from "#server";
import { Server } from "#server";
import { ThisBrowser } from "#this-browser";

export const WORK = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0b001";
export const FAMILY = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0b002";
const collection = (
  id: string,
  name: string,
  sharedUntil: number | null
): Collection => ({
  color: "blue",
  icon: "briefcase",
  id,
  name,
  sharedUntil,
});
/** A work browser sees only the first one. */
export const collections = [
  collection(WORK, "Trabalho", Number.MAX_SAFE_INTEGER),
  collection(FAMILY, "Família", null),
];

/**
 * With `deaf`, writes arrive and nobody hears the answers. With `slow`, each
 * answer takes five seconds.
 */
type Network = "deaf" | "off" | "on" | "slow";

/**
 * A server with one owner, that keeps every write it hears. `apps/worker/test`
 * holds the real one to the same rules.
 */
export const makeServer = () => {
  const notes = new Map<string, Note>();
  const heard: NoteWrite[] = [];
  const events = Effect.runSync(Queue.unbounded<NoteEvent>());
  let network: Network = "on";
  /** A request that arrives again returns what it returned before. */
  const receipts = new Map<string, Note>();
  const erased = new Set<string>();
  /** Changes of state that arrived. */
  const moves: NoteStateChange[] = [];

  /** Tells the live connection, as the real one does before it answers. */
  const tell = (event: NoteEvent) => Queue.offerUnsafe(events, event);

  const apply = (
    id: string,
    sent: Pick<NoteWrite, "baseRevision" | "body" | "collection" | "title">
  ) => {
    const saved = notes.get(id);
    const note = {
      body: sent.body,
      collection:
        sent.collection === undefined
          ? (saved?.collection ?? null)
          : sent.collection,
      editedAt: 0,
      id,
      revision: sent.baseRevision + 1,
      title: sent.title,
    };
    notes.set(id, note);
    return note;
  };

  const move = (id: string, state: LifecycleState, now = 0) => {
    const { eraseAt: _, ...saved } = notes.get(id) as Note;
    const note = {
      ...saved,
      collection: null,
      revision: saved.revision + 1,
      ...(state === "trashed" ? { eraseAt: now + TRASH_MILLIS } : {}),
    };
    notes.set(id, note);
    return note;
  };

  const erase = (id: string) => {
    notes.delete(id);
    erased.add(id);
  };

  /** What a refusal says about the text it did not take. */
  const keepCopy = (
    { body, keepBoth, operationId, title }: NoteWrite,
    saved: Note | undefined
  ) => {
    if (!keepBoth) {
      return {};
    }
    const isSame = saved?.body === body && saved.title === title;
    const id = copyIdOf(operationId);
    if (isBlank({ body, title }) || isSame || erased.has(id)) {
      return { copy: null };
    }
    const before = notes.get(id);
    if (before) {
      return { copy: lifecycleOf(before) === "active" ? before : null };
    }
    const copy = apply(id, { baseRevision: 0, body, title });
    tell({ _tag: "NoteWritten", note: copy });
    return { copy };
  };

  const answer = <A>(value: A) =>
    Effect.gen(function* () {
      if (network === "slow") {
        yield* Effect.sleep("5 seconds");
      }
      return network === "deaf"
        ? yield* Effect.fail("offline" as const)
        : value;
    });
  const refuse = (reason: RefusalReason) =>
    Effect.flatMap(answer(reason), () =>
      Effect.fail(new WriteRefused({ reason }))
    );
  const reached = Effect.suspend(() =>
    network === "off" ? Effect.fail("offline" as const) : Effect.void
  );

  const write = (id: string, payload: NoteWrite) =>
    Effect.gen(function* () {
      yield* reached;
      heard.push(payload);
      const current = notes.get(id);
      const isHere = current
        ? lifecycleOf(current) === "active"
        : payload.baseRevision === 0 && !erased.has(id);
      const receipt = receipts.get(payload.operationId);
      if (receipt) {
        return isHere || !payload.keepBoth
          ? yield* answer(receipt)
          : yield* refuse({ _tag: "NotFound", copy: null });
      }
      if (!isHere) {
        return yield* refuse({
          _tag: "NotFound",
          ...keepCopy(payload, current),
        });
      }
      if (current && current.revision !== payload.baseRevision) {
        return yield* refuse({
          _tag: "Stale",
          current,
          ...keepCopy(payload, current),
        });
      }
      const note = apply(id, payload);
      receipts.set(payload.operationId, note);
      return yield* answer(note);
    });

  const changeState = (id: string, change: NoteStateChange) =>
    Effect.gen(function* () {
      yield* reached;
      moves.push(change);
      const { operationId, state } = change;
      const saved = notes.get(id);
      if (!saved) {
        return yield* refuse({ _tag: "NotFound" });
      }
      if (receipts.has(operationId) || lifecycleOf(saved) === state) {
        return yield* answer(saved);
      }
      const note = move(id, state, yield* Clock.currentTimeMillis);
      receipts.set(operationId, note);
      return yield* answer(note);
    });

  return {
    /** What another browser does. This one only hears of it with `tell`. */
    elsewhere: (
      id: string,
      change: Partial<Pick<NoteWrite, "body" | "collection">>,
      { tell: tells = false } = {}
    ) => {
      const { body = "", revision = 0, title = "" } = notes.get(id) ?? {};
      const note = apply(id, {
        baseRevision: revision,
        body,
        title,
        ...change,
      });
      if (tells) {
        tell({ _tag: "NoteWritten", note });
      }
    },
    /** Another browser, or the 30 days, erases it for good. */
    erasedElsewhere: (id: string) => {
      erase(id);
      tell({ _tag: "NoteRemoved", id });
    },
    /** Another browser moves it to **Trash** or back. */
    movedElsewhere: (
      id: string,
      state: LifecycleState,
      { tell: tells = false } = {}
    ) => {
      const note = move(id, state);
      if (tells) {
        tell(
          state === "trashed"
            ? { _tag: "NoteRemoved", id, trashed: note }
            : { _tag: "NoteWritten", note }
        );
      }
    },
    layer: Layer.succeed(
      Server,
      Server.of({
        api: {
          notes: {
            write: ({
              params,
              payload,
            }: {
              readonly params: { readonly id: string };
              readonly payload: NoteWrite;
            }) => write(params.id, payload),
            changeState: ({
              params,
              payload,
            }: {
              readonly params: { readonly id: string };
              readonly payload: NoteStateChange;
            }) => changeState(params.id, payload),
            erase: ({
              payload,
            }: {
              readonly payload: typeof NotesToErase.Type;
            }) =>
              Effect.map(reached, () => {
                for (const { id, revision } of payload.notes) {
                  const note = notes.get(id);
                  if (note?.eraseAt && note.revision === revision) {
                    erase(id);
                  }
                }
              }),
          },
        } as never,
        live: () =>
          Stream.suspend(() =>
            Stream.concat(
              Stream.make({
                _tag: "Snapshot" as const,
                collections,
                notes: [...notes.values()].filter(
                  (note) => lifecycleOf(note) === "active"
                ),
                trash: [...notes.values()].filter(
                  (note) => lifecycleOf(note) === "trashed"
                ),
                arrivals: [],
              }),
              Stream.fromQueue(events)
            )
          ),
        arrivals: Stream.empty,
      })
    ),
    /** Every write that arrived, refused ones included. */
    heard,
    moves,
    saved: (id: string) => notes.get(id),
    /** Every note it has. */
    savedAll: () => [...notes.values()],
    turn: (next: Network) => {
      network = next;
    },
  };
};

export type FakeServer = ReturnType<typeof makeServer>;

/** Runs a test as a personal browser, with a clock that the test moves. */
export const onPhone = (
  server: FakeServer,
  test: (sync: NoteSync["Service"]) => Effect.Effect<void>,
  /** What the last window left on the device, and then what this one does. */
  records: NoteRecord[] = []
) => {
  const opened = [...records];
  const phone = Layer.mergeAll(
    server.layer,
    Layer.succeed(ThisBrowser, {
      checkSignIn: Effect.succeed("current" as const),
      owner: "ana",
      personal: true,
    }),
    Layer.succeed(NoteStore, {
      failed: () => false,
      flush: () => Promise.resolve(),
      keep: (id, record) => {
        const at = records.findIndex((kept) => kept.id === id);
        records.splice(
          at < 0 ? records.length : at,
          1,
          ...(record ? [record] : [])
        );
      },
      keepPlace: () => undefined,
      opened: { place: undefined, records: opened },
      watch: () => undefined,
    })
  );
  return Effect.gen(function* () {
    // The snapshot arrives first.
    yield* TestClock.adjust(0);
    yield* test(yield* NoteSync);
  }).pipe(
    Effect.provide(NoteSync.layer.pipe(Layer.provide(phone))),
    Effect.provide(TestClock.layer()),
    Effect.scoped,
    Effect.runPromise
  );
};
