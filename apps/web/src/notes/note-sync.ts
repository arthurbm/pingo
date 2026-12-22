import type { NewCollection } from "@pingo/domain";
import { Collection } from "@pingo/domain";
import {
  Clock,
  Context,
  Effect,
  FiberSet,
  Latch,
  Layer,
  Queue,
  Schema,
  Stream,
} from "effect";
import type { NoteEvent } from "#server";
import { Server } from "#server";
import { ThisBrowser } from "#this-browser";
import { isShared } from "./destination.ts";
import { knownCollections } from "./known-collections.ts";
import type {
  LocalNote as Local,
  NoteChange,
  NoteRecord,
  Sending,
} from "./note-record.ts";
import {
  confirmed,
  discarded,
  dueAt,
  emptyRecord,
  heard,
  isUnsent,
  LocalNote,
  refused,
  stalled,
  startWrite,
  textOf,
  toLocalNote,
  toWrite,
  triedAgain,
  typed,
} from "./note-record.ts";
import { NoteStore } from "./note-store.ts";

const FIRST_RETRY_MILLIS = 500;
const LONGEST_RETRY_MILLIS = 30_000;
/** How often text goes again after the owner reached a limit. */
const LIMIT_RETRY_MILLIS = 5 * 60_000;
/** Sending goes on if the device takes longer than this to keep the text. */
const STORE_MILLIS = 1000;

/** A work browser says that its access is about to end this long before. */
const WARNING_MILLIS = 10 * 60 * 1000;
/** How often to compare the time. A timer alone stops while a computer sleeps. */
const CLOCK_MILLIS = 10_000;

/** Every **Note** this browser knows, and whether it is hearing about changes. */
export const NoteBook = Schema.Struct({
  /**
   * Where the time of a **Restricted Session** stands. With `over`, nothing is
   * left here. A personal browser is always `open`.
   */
  access: Schema.Literals(["open", "ending", "over"]),
  /** Every **Collection** this browser may know, in the order of creation. */
  collections: Schema.Array(Collection),
  /** Whether the server's notes ever arrived, or this is only what was here. */
  complete: Schema.Boolean,
  /**
   * `lost` while there is no connection and `signedOut` while the owner of
   * these notes is not the one signed in. Both keep trying.
   */
  connection: Schema.Literals(["connecting", "live", "lost", "signedOut"]),
  /**
   * Where unsent text is. `kept` survives closing the app. With `failed` and
   * `unused` it is only in this window, because the device refused or because
   * this browser is not a personal one. `kept` cannot know about text typed a
   * moment ago, so code that leaves the page asks `keepAll` first.
   */
  device: Schema.Literals(["kept", "failed", "unused"]),
  /**
   * Whether the server answered that too many requests came. It is there, and
   * takes text again within `LIMIT_SECONDS`.
   */
  limited: Schema.Boolean,
  notes: Schema.ReadonlyMap(Schema.String, LocalNote),
});
export type NoteBook = typeof NoteBook.Type;

/** Why there is no new **Collection**. */
export const CollectionFailure = Schema.Literals(["Failed", "Full", "Limited"]);
export type CollectionFailure = typeof CollectionFailure.Type;

/** Whether any work browser sees what is in this **Collection**. */
export const isVisibleAtWork = (
  { collections }: NoteBook,
  id: string | null
): boolean =>
  collections.some(
    (collection) => collection.id === id && isShared(collection)
  );

/** Whether none does, for sure. A **Collection** not heard of may be shared. */
const isPrivate = (book: NoteBook, id: string | null): boolean =>
  id === null ||
  (book.collections.some((collection) => collection.id === id) &&
    !isVisibleAtWork(book, id));

/**
 * A **Pending Capture** or edit: text that is not on its way right now. Text in
 * an ordinary save is not pending, so nothing flashes while writing.
 */
export const isPending = ({ connection }: NoteBook, note: Local): boolean => {
  const { state } = note;
  if (state._tag === "Confirmed" || state._tag === "Refused") {
    return false;
  }
  return (
    (state._tag === "Sending" && state.retrying) ||
    connection === "lost" ||
    connection === "signedOut"
  );
};

/**
 * The browser's copy of the owner's **Notes**, and the only code that speaks the
 * write protocol. An editor says what was typed. Saving, retrying, merging what
 * other browsers write and reconnecting happen here, whatever is on screen.
 */
export class NoteSync extends Context.Service<
  NoteSync,
  {
    /** The current notes, then again after every change. */
    readonly changes: Stream.Stream<NoteBook>;
    /** Creates a **Collection** and returns its ID. It needs a connection. */
    readonly createCollection: (
      collection: NewCollection
    ) => Effect.Effect<string, CollectionFailure>;
    /** What `changes` last said. */
    readonly current: () => NoteBook;
    /** Gives up the text the server refused and shows the saved one. */
    readonly discard: (id: string) => void;
    /**
     * Records what was typed or where it should go, at once. An unknown ID starts a **Draft**, which
     * becomes a **Note** at its first automatic save.
     */
    readonly edit: (id: string, change: NoteChange) => void;
    /**
     * Keeps on the device and sends what is waiting, without the usual pauses.
     * All notes by default.
     */
    readonly flush: (id?: string) => void;
    readonly get: (id: string) => Local | undefined;
    /**
     * Keeps everything on the device now. Only if it says `true` can the page
     * be left without losing text.
     */
    readonly keepAll: Effect.Effect<boolean>;
    /** Keeps this **Note** on the device while it is the open one. */
    readonly keepOpen: (id: string) => void;
    /** Tries the device, the connection and every waiting write again now. */
    readonly retry: () => void;
  }
>()("pingo/NoteSync") {
  static readonly layer = Layer.effect(
    NoteSync,
    Effect.gen(function* () {
      const browser = yield* ThisBrowser;
      const server = yield* Server;
      const store = yield* NoteStore;
      const clock = yield* Clock.Clock;
      const now = () => clock.currentTimeMillisUnsafe();
      const fork = yield* FiberSet.makeRuntime<never>();

      const records = new Map<string, NoteRecord>();
      const deviceState = () => {
        if (!browser.personal) {
          return "unused";
        }
        return store.failed() ? "failed" : "kept";
      };
      let book: NoteBook = {
        access: "open",
        collections: browser.personal ? knownCollections.of(browser.owner) : [],
        complete: false,
        connection: "connecting",
        device: deviceState(),
        limited: false,
        notes: new Map(),
      };
      let openId: string | undefined;
      const watchers = new Set<(current: NoteBook) => void>();

      const publish = (next: NoteBook) => {
        book = next;
        for (const watcher of watchers) {
          watcher(book);
        }
      };

      const setLimited = (limited: boolean) => {
        if (book.limited !== limited) {
          publish({ ...book, limited });
        }
      };

      const learn = (collections: readonly Collection[]) => {
        if (browser.personal) {
          knownCollections.keep(browser.owner, collections);
        }
        publish({ ...book, collections });
      };

      /** Nothing of the owner stays here, in memory or on screen. */
      const hideAll = (access: NoteBook["access"]) => {
        records.clear();
        publish({
          ...book,
          access,
          collections: [],
          complete: false,
          notes: new Map(),
        });
      };

      const persist = (record: NoteRecord) =>
        store.keep(
          record.id,
          isUnsent(record) || record.id === openId ? record : undefined
        );

      const put = (record: NoteRecord) => {
        records.set(record.id, record);
        persist(record);
        const notes = new Map(book.notes);
        notes.set(record.id, toLocalNote(record));
        publish({ ...book, notes });
      };

      const change = (
        id: string,
        transition: (record: NoteRecord) => NoteRecord
      ) => {
        const before = records.get(id) ?? emptyRecord(id);
        const after = transition(before);
        if (after !== before) {
          put(after);
        }
        return after;
      };

      const isPrivateNow = (id: string | null) => isPrivate(book, id);
      const dueOf = (record: NoteRecord | undefined) =>
        record && dueAt(record, isPrivateNow);

      /** Confirmed since this connection attempt began, so its snapshot may lack them. */
      const newerThanSnapshot = new Set<string>();
      /** Notes to send without waiting for a pause. */
      const urgent = new Set<string>();
      /** Notes that already have a sender, which keeps one write in flight. */
      const senders = new Set<string>();
      /** Cuts every wait short: a pause that ended early or a retry worth making now. */
      const nudge = Latch.makeUnsafe();
      const wait = (millis: number) =>
        Effect.raceFirst(Effect.sleep(millis), nudge.await);

      /**
       * One attempt. A number is how many seconds to wait because of a limit, and
       * `undefined` means that nobody knows whether it was applied.
       */
      const attempt = (id: string, write: Sending) =>
        server.api.notes
          .write({
            params: { id },
            payload: toWrite(write, records.get(id), now()),
          })
          .pipe(
            Effect.timeout("30 seconds"),
            Effect.map(
              (receipt) => (record: NoteRecord) => confirmed(record, receipt)
            ),
            Effect.catchTag("WriteRefused", ({ reason }) =>
              Effect.succeed((record: NoteRecord) => refused(record, reason))
            ),
            Effect.catchTag("TooManyAttempts", ({ seconds }) =>
              Effect.succeed(seconds)
            ),
            Effect.catchCause(() => Effect.succeed(undefined))
          );

      const deliver = Effect.fn("NoteSync.deliver")(function* (
        id: string,
        write: Sending
      ) {
        let retryIn = FIRST_RETRY_MILLIS;
        while (true) {
          const settle = yield* attempt(id, write);
          setLimited(typeof settle === "number");
          if (typeof settle === "function") {
            newerThanSnapshot.add(id);
            change(id, settle);
            return;
          }
          change(id, stalled);
          if (settle !== undefined) {
            yield* wait(settle * 1000);
            continue;
          }
          yield* wait(retryIn);
          retryIn = Math.min(retryIn * 2, LONGEST_RETRY_MILLIS);
        }
      });

      const keptOnDevice = Effect.promise(() => store.flush()).pipe(
        Effect.timeoutOption(STORE_MILLIS)
      );
      const keepAll = Effect.map(
        keptOnDevice,
        (answer) => answer._tag === "Some" && deviceState() === "kept"
      );

      /** Sends one note until nothing about it is left to send. */
      const sendAll = Effect.fn("NoteSync.sendAll")(function* (id: string) {
        while (true) {
          const record = records.get(id);
          if (record?.sending) {
            // Kept before it leaves. If the page dies before the answer, the
            // next one repeats this very write instead of a second one.
            yield* keptOnDevice;
            yield* deliver(id, record.sending);
            continue;
          }
          const due = dueOf(record);
          if (due === undefined) {
            urgent.delete(id);
            senders.delete(id);
            return;
          }
          const pause = due - (yield* Clock.currentTimeMillis);
          if (pause > 0 && !urgent.has(id)) {
            yield* wait(pause);
            continue;
          }
          urgent.delete(id);
          change(id, (current) => startWrite(current, crypto.randomUUID()));
        }
      });

      const send = (id: string) => {
        if (!senders.has(id)) {
          senders.add(id);
          fork(sendAll(id));
        }
      };

      const flush = (id?: string) => {
        for (const waiting of id === undefined ? records.keys() : [id]) {
          const record = records.get(waiting);
          // What was typed during a write leaves right after it.
          if (record?.sending || dueOf(record) !== undefined) {
            urgent.add(waiting);
          }
        }
        store.flush();
        fork(nudge.release);
      };

      /** The server no longer has it, or no longer shows it here. */
      const drop = (id: string) => {
        const record = records.get(id);
        // Text the server never got stays here.
        if (record?.unconfirmed) {
          records.set(id, { ...record, saved: undefined });
        } else {
          records.delete(id);
          store.keep(id, undefined);
        }
      };

      const everyNote = () =>
        new Map(
          Array.from(records, ([id, record]) => [id, toLocalNote(record)])
        );

      const receive = (event: NoteEvent) => {
        if (event._tag === "NoteWritten") {
          change(event.note.id, (record) => heard(record, event.note));
          return;
        }
        if (event._tag === "CollectionsChanged") {
          learn(event.collections);
          return;
        }
        if (event._tag === "NoteRemoved") {
          drop(event.id);
          publish({ ...book, notes: everyNote() });
          return;
        }
        if (event._tag === "SessionChanged") {
          // A work browser has to ask before it shows anything again. A
          // personal one may hold text that is nowhere else, and asks too.
          if (!browser.personal) {
            hideAll("open");
          }
          return;
        }
        learn(event.collections);
        const present = new Set(event.notes.map(({ id }) => id));
        for (const id of [...records.keys()]) {
          if (!(present.has(id) || newerThanSnapshot.has(id))) {
            drop(id);
          }
        }
        for (const note of event.notes) {
          const record = records.get(note.id) ?? emptyRecord(note.id);
          const updated = heard(record, note);
          records.set(note.id, updated);
          persist(updated);
        }
        publish({
          ...book,
          complete: true,
          connection: "live",
          limited: false,
          notes: everyNote(),
        });
        fork(nudge.release);
      };

      /** Takes in what an earlier window of this browser did not get to send. */
      const resume = (kept: readonly NoteRecord[]) => {
        for (const record of kept) {
          const here = records.get(record.id);
          if (here && isUnsent(here)) {
            // Both windows changed the same note. This one's text goes on and
            // the other becomes a note of its own, so neither is lost.
            const id = crypto.randomUUID();
            change(id, (empty) => typed(empty, textOf(record), now()));
            send(id);
            continue;
          }
          change(record.id, () =>
            record.sending ? stalled(record) : triedAgain(record)
          );
          send(record.id);
        }
      };
      store.watch({
        found: ({ records: kept }) => resume(kept),
        settled: () => publish({ ...book, device: deviceState() }),
      });
      resume(store.opened.records);

      const lost = () => {
        if (book.connection === "live" || book.connection === "connecting") {
          publish({ ...book, connection: "lost" });
        }
      };
      const restarts = yield* Queue.sliding<void>(1);

      yield* server
        .live({
          connecting: Effect.sync(() => newerThanSnapshot.clear()),
          lost: Effect.gen(function* () {
            lost();
            const signIn = yield* browser.checkSignIn;
            if (signIn === "left" && (yield* keepAll)) {
              // Nothing of the owner stays on screen, and nothing is lost.
              location.replace("/");
              return;
            }
            setLimited(signIn === "limited");
            if (signIn !== "unknown" && signIn !== "limited") {
              publish({
                ...book,
                connection: signIn === "current" ? "lost" : "signedOut",
              });
            }
          }),
        })
        .pipe(
          Stream.runForEach((event) => Effect.sync(() => receive(event))),
          // A restart opens a new connection without the pause between retries.
          Effect.raceFirst(Queue.take(restarts)),
          Effect.forever,
          Effect.forkScoped
        );

      /**
       * Compares the end of a **Restricted Session** with this computer's clock,
       * so that the notes go away even without a connection. The server decides
       * on its own. If it says that the time is not over, this clock is wrong.
       */
      const watchEnd = Effect.gen(function* () {
        while (true) {
          const ends =
            book.collections[0]?.sharedUntil ?? Number.POSITIVE_INFINITY;
          const left = ends - (yield* Clock.currentTimeMillis);
          if (left <= 0) {
            hideAll("over");
            if ((yield* browser.checkSignIn) === "current") {
              publish({ ...book, access: "open" });
              yield* Queue.offer(restarts, undefined);
              return;
            }
          } else if (left <= WARNING_MILLIS && book.access === "open") {
            publish({ ...book, access: "ending" });
          }
          const next = left > WARNING_MILLIS ? left - WARNING_MILLIS : left;
          yield* wait(left > 0 ? Math.min(next, CLOCK_MILLIS) : CLOCK_MILLIS);
        }
      });
      if (!browser.personal) {
        yield* Effect.forkScoped(watchEnd);
      }

      /** Sends again what a limit refused. There may be room by now. */
      const tryLimited = () => {
        for (const [id, record] of records) {
          if (change(id, triedAgain) !== record) {
            send(id);
          }
        }
      };
      yield* Effect.sync(tryLimited).pipe(
        Effect.delay(LIMIT_RETRY_MILLIS),
        Effect.forever,
        Effect.forkScoped
      );

      const retry = () => {
        tryLimited();
        store.flush();
        if (book.connection !== "live") {
          Queue.offerUnsafe(restarts, undefined);
        }
        fork(nudge.release);
      };

      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const listening = new AbortController();
          const { signal } = listening;
          document.addEventListener(
            "visibilitychange",
            () => {
              if (document.visibilityState === "hidden") {
                // The page may never run again.
                flush();
              } else {
                retry();
              }
            },
            { signal }
          );
          window.addEventListener("online", retry, { signal });
          window.addEventListener(
            "offline",
            () => {
              // An open socket can take minutes to notice.
              lost();
              setLimited(false);
              Queue.offerUnsafe(restarts, undefined);
            },
            { signal }
          );
          return listening;
        }),
        (listening) => Effect.sync(() => listening.abort())
      );

      return {
        changes: Stream.callback<NoteBook>(
          (queue) =>
            Effect.acquireRelease(
              Effect.sync(() => {
                const watcher = (current: NoteBook) =>
                  Queue.offerUnsafe(queue, current);
                watchers.add(watcher);
                watcher(book);
                return watcher;
              }),
              (watcher) => Effect.sync(() => watchers.delete(watcher))
            ),
          // Whoever falls behind only needs the latest.
          { bufferSize: 1, strategy: "sliding" }
        ),
        createCollection: Effect.fn("NoteSync.createCollection")(
          function* (collection) {
            const same = book.collections.find(
              ({ name }) => name.toLowerCase() === collection.name.toLowerCase()
            );
            if (same) {
              return same.id;
            }
            const id = crypto.randomUUID();
            yield* server.api.collections.create({
              params: { id },
              payload: collection,
            });
            // The live event with it may still be on its way.
            if (!book.collections.some((known) => known.id === id)) {
              learn([
                ...book.collections,
                { ...collection, id, sharedUntil: null },
              ]);
            }
            return id;
          },
          Effect.timeout("15 seconds"),
          Effect.mapError(({ _tag }): CollectionFailure => {
            if (_tag === "TooManyAttempts") {
              return "Limited";
            }
            return _tag === "CollectionsFull" ? "Full" : "Failed";
          })
        ),
        current: () => book,
        discard: (id) => {
          change(id, (record) => discarded(record, isPrivateNow));
          send(id);
        },
        edit: (id, what) => {
          change(id, (record) => typed(record, what, now()));
          send(id);
        },
        flush,
        get: (id) => book.notes.get(id),
        keepAll,
        keepOpen: (id) => {
          const before = openId;
          openId = id;
          for (const changed of [before, id]) {
            const record =
              changed === undefined ? undefined : records.get(changed);
            if (record) {
              persist(record);
            }
          }
        },
        retry,
      };
    })
  );
}
