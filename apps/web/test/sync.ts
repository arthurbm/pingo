import type { Collection, Note, NoteWrite, RefusalReason } from "@pingo/domain";
import { TooManyAttempts, WriteRefused } from "@pingo/domain";
import { Effect, Layer, Queue, Stream } from "effect";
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

/** A server with one owner, that keeps every write it hears. */
export const makeServer = () => {
  const notes = new Map<string, Note>();
  const heard: NoteWrite[] = [];
  const events = Effect.runSync(Queue.unbounded<NoteEvent>());
  let network: Network = "on";
  /** A write that arrives again returns what it returned before. */
  const receipts = new Map<string, Note>();

  const apply = (id: string, sent: NoteWrite) => {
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

  const reasonAgainst = (
    current: Note | undefined,
    { baseRevision }: NoteWrite
  ): RefusalReason | undefined => {
    if (current && current.revision !== baseRevision) {
      return { _tag: "Stale", current };
    }
    return network === "full" ? { _tag: "Full" } : undefined;
  };

  const write = (id: string, payload: NoteWrite) =>
    Effect.gen(function* () {
      if (network === "off") {
        return yield* Effect.fail("offline" as const);
      }
      heard.push(payload);
      if (network === "limited") {
        return yield* new TooManyAttempts({ seconds: 60 });
      }
      const current = notes.get(id);
      let receipt = receipts.get(payload.operationId);
      if (!receipt) {
        const reason = reasonAgainst(current, payload);
        if (reason) {
          return yield* new WriteRefused({ reason });
        }
        receipt = apply(id, payload);
        receipts.set(payload.operationId, receipt);
      }
      if (network === "slow") {
        yield* Effect.sleep("5 seconds");
      }
      return network === "deaf"
        ? yield* Effect.fail("offline" as const)
        : receipt;
    });

  return {
    /** What another browser does. This one only hears of it with `tell`. */
    elsewhere: (
      id: string,
      change: Partial<Pick<NoteWrite, "body" | "collection">>,
      { tell = false } = {}
    ) => {
      const { body = "", revision = 0, title = "" } = notes.get(id) ?? {};
      const note = apply(id, {
        baseRevision: revision,
        body,
        operationId: "",
        title,
        ...change,
      });
      if (tell) {
        Queue.offerUnsafe(events, { _tag: "NoteWritten", note });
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
          },
        } as never,
        login: {} as never,
        live: () =>
          Stream.suspend(() =>
            Stream.concat(
              Stream.make({
                _tag: "Snapshot" as const,
                collections,
                notes: [...notes.values()],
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
  /** What the last window left on the device. */
  records: readonly NoteRecord[] = []
) => {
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
      keep: () => undefined,
      keepPlace: () => undefined,
      opened: { place: undefined, records },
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
