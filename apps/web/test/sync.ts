import type {
  Collection,
  LifecycleState,
  Note,
  NoteLabelChange,
  NoteStateChange,
  NotesToErase,
  NoteWrite,
  PinPlace,
  Pins,
  RefusalReason,
} from "@pingo/domain";
import {
  copyIdOf,
  isBlank,
  isTrashed,
  labelKeyOf,
  lifecycleOf,
  placePin,
  TooManyAttempts,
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
 * answer takes five seconds. With `full`, the owner is at a limit. With
 * `limited`, too many requests came in the last minute.
 */
type Network = "deaf" | "full" | "limited" | "off" | "on" | "slow";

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
  let existing: readonly Collection[] = collections;
  /** Changes of state that arrived. */
  const moves: NoteStateChange[] = [];
  /** Changes of **Labels** that arrived. */
  const labelled: NoteLabelChange[] = [];
  let pins: Pins & { readonly revision: number } = { notes: [], revision: 0 };

  /** Tells the live connection, as the real one does before it answers. */
  const tell = (event: NoteEvent) => Queue.offerUnsafe(events, event);

  const apply = (
    id: string,
    sent: Pick<NoteWrite, "baseRevision" | "body" | "collection" | "title">
  ) => {
    const saved = notes.get(id);
    const wanted =
      sent.collection === undefined
        ? (saved?.collection ?? null)
        : sent.collection;
    const { eraseAt: _, ...rest } = saved ?? {};
    const note: Note = {
      ...rest,
      body: sent.body,
      // The Inbox, for one that is gone.
      collection: existing.some((known) => known.id === wanted) ? wanted : null,
      editedAt: 0,
      id,
      revision: (saved?.revision ?? 0) + 1,
      title: sent.title,
    };
    notes.set(id, note);
    return note;
  };

  const setPins = (order: readonly string[]) => {
    pins = { notes: order, revision: pins.revision + 1 };
    tell({ _tag: "CollectionsChanged", collections: existing, pins });
  };

  const relabel = (id: string, add: readonly string[], remove = add) => {
    const saved = notes.get(id) as Note;
    const gone = [...add, ...remove].map(labelKeyOf);
    const kept = (saved.labels ?? []).filter(
      (name) => !gone.includes(labelKeyOf(name))
    );
    const note = {
      ...saved,
      labels: [...kept, ...add].sort((a, b) => a.localeCompare(b)),
      revision: saved.revision + 1,
    };
    notes.set(id, note);
    return note;
  };

  const move = (id: string, state: LifecycleState, now = 0) => {
    const { archived: _, eraseAt, ...saved } = notes.get(id) as Note;
    const isTrash = state === "trashed" || eraseAt !== undefined;
    const note: Note = {
      ...saved,
      collection: isTrash ? null : saved.collection,
      revision: saved.revision + 1,
      ...(state === "archived" ? { archived: true } : {}),
      ...(state === "trashed" ? { eraseAt: now + TRASH_MILLIS } : {}),
    };
    notes.set(id, note);
    if (pins.notes.includes(id)) {
      setPins(pins.notes.filter((other) => other !== id));
    }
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
      return { copy: isTrashed(before) ? null : before };
    }
    if (network === "full") {
      return;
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

  /** The Worker refuses it before it reaches the owner. */
  const counted = Effect.suspend(() =>
    network === "limited"
      ? Effect.fail(new TooManyAttempts({ seconds: 60 }))
      : Effect.void
  );

  const isHere = (id: string, { baseRevision }: NoteWrite) => {
    const current = notes.get(id);
    return current
      ? !isTrashed(current)
      : baseRevision === 0 && !erased.has(id);
  };

  /** Why the server says no, and the copy it makes then. */
  const reasonAgainst = (
    id: string,
    payload: NoteWrite
  ): RefusalReason | undefined => {
    const current = notes.get(id);
    const here = isHere(id, payload);
    if (here && (current?.revision ?? 0) === payload.baseRevision) {
      // Moving a note takes no room.
      const isMove = current?.body === payload.body;
      return network === "full" && !isMove ? { _tag: "Full" } : undefined;
    }
    const kept = keepCopy(payload, current);
    if (!kept) {
      return { _tag: "Full" };
    }
    return here && current
      ? { _tag: "Stale", current, ...kept }
      : { _tag: "NotFound", ...kept };
  };

  const write = (id: string, payload: NoteWrite) =>
    Effect.gen(function* () {
      yield* reached;
      heard.push(payload);
      yield* counted;
      const receipt = receipts.get(payload.operationId);
      if (receipt) {
        return isHere(id, payload) || !payload.keepBoth
          ? yield* answer(receipt)
          : yield* refuse({ _tag: "NotFound", copy: null });
      }
      const reason = reasonAgainst(id, payload);
      if (reason) {
        return yield* refuse(reason);
      }
      const note = apply(id, payload);
      receipts.set(payload.operationId, note);
      tell({ _tag: "NoteWritten", note });
      return yield* answer(note);
    });

  const changeState = (id: string, change: NoteStateChange) =>
    Effect.gen(function* () {
      yield* reached;
      moves.push(change);
      yield* counted;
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

  const label = (id: string, change: NoteLabelChange) =>
    Effect.gen(function* () {
      yield* reached;
      labelled.push(change);
      yield* counted;
      const saved = notes.get(id);
      if (!saved || isTrashed(saved)) {
        return yield* refuse({ _tag: "NotFound" });
      }
      if (network === "full") {
        return yield* refuse({ _tag: "LabelsFull" });
      }
      if (receipts.has(change.operationId)) {
        return yield* answer(saved);
      }
      const note = relabel(id, change.add, change.remove);
      receipts.set(change.operationId, note);
      return yield* answer(note);
    });

  const pin = (id: string, place: PinPlace | null) =>
    Effect.gen(function* () {
      yield* reached;
      yield* counted;
      const saved = notes.get(id);
      if (place && !(saved && lifecycleOf(saved) === "active")) {
        return yield* refuse({ _tag: "NotFound" });
      }
      setPins(
        place
          ? placePin(pins.notes, id, place)
          : pins.notes.filter((other) => other !== id)
      );
      return yield* answer(pins);
    });

  const inState = (state: LifecycleState) =>
    [...notes.values()].filter((note) => lifecycleOf(note) === state);

  const snapshot = (): NoteEvent => ({
    _tag: "Snapshot",
    archive: inState("archived"),
    arrivals: [],
    collections: existing,
    labels: [],
    notes: inState("active"),
    pins,
    trash: inState("trashed"),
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
          state === "active"
            ? { _tag: "NoteWritten", note }
            : { _tag: "NoteRemoved", id, [state]: note }
        );
      }
    },
    /** Another browser adds **Labels**. */
    labelledElsewhere: (id: string, add: readonly string[]) => {
      tell({ _tag: "NoteWritten", note: relabel(id, add) });
    },
    /** Another browser changes the order of the pins. */
    pinnedElsewhere: setPins,
    /** Another browser deletes a **Collection**. */
    removedElsewhere: (id: string) => {
      existing = existing.filter((known) => known.id !== id);
      for (const [note, saved] of notes) {
        if (saved.collection === id) {
          notes.set(note, { ...saved, collection: null });
        }
      }
      tell({ _tag: "CollectionsChanged", collections: existing, removed: id });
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
            label: ({
              params,
              payload,
            }: {
              readonly params: { readonly id: string };
              readonly payload: NoteLabelChange;
            }) => label(params.id, payload),
            pin: ({
              params,
              payload,
            }: {
              readonly params: { readonly id: string };
              readonly payload: PinPlace;
            }) => pin(params.id, payload),
            unpin: ({ params }: { readonly params: { readonly id: string } }) =>
              pin(params.id, null),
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
        login: {} as never,
        live: () =>
          Stream.suspend(() =>
            Stream.concat(Stream.make(snapshot()), Stream.fromQueue(events))
          ),
        arrivals: Stream.empty,
      })
    ),
    /** Every write that arrived, refused ones included. */
    heard,
    labelled,
    moves,
    pins: () => pins.notes,
    saved: (id: string) => notes.get(id),
    /** Every note it has. */
    savedAll: () => [...notes.values()],
    /** What a connection would start with now. */
    snapshot,
    tell,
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
