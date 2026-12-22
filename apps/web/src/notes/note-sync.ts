import type { LiveEvent, NoteText, NoteWrite } from "@pingo/domain";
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
import { Server } from "#server";
import { ThisBrowser } from "#this-browser";
import type { LocalNote as Local, NoteRecord } from "./note-record.ts";
import {
  confirmed,
  discarded,
  dueAt,
  emptyRecord,
  heard,
  LocalNote,
  refused,
  stalled,
  startWrite,
  toLocalNote,
  typed,
} from "./note-record.ts";

const FIRST_RETRY_MILLIS = 500;
const LONGEST_RETRY_MILLIS = 30_000;

/** Every **Note** this browser knows, and whether it is hearing about changes. */
export const NoteBook = Schema.Struct({
  /**
   * `connecting` until the first snapshot. `lost` while there is no connection
   * and `signedOut` while the owner of these notes is not the one signed in.
   * Both keep trying.
   */
  connection: Schema.Literals(["connecting", "live", "lost", "signedOut"]),
  notes: Schema.ReadonlyMap(Schema.String, LocalNote),
});
export type NoteBook = typeof NoteBook.Type;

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
    /** Gives up the text the server refused and shows the saved one. */
    readonly discard: (id: string) => void;
    /**
     * Records what was typed, at once. An unknown ID starts a **Draft**, which
     * becomes a **Note** at its first automatic save.
     */
    readonly edit: (id: string, change: Partial<NoteText>) => void;
    /** Sends what is waiting without the usual pause. All notes by default. */
    readonly flush: (id?: string) => void;
    readonly get: (id: string) => Local | undefined;
  }
>()("pingo/NoteSync") {
  static readonly layer = Layer.effect(
    NoteSync,
    Effect.gen(function* () {
      const browser = yield* ThisBrowser;
      const server = yield* Server;
      const fork = yield* FiberSet.makeRuntime<never>();

      const records = new Map<string, NoteRecord>();
      let book: NoteBook = { connection: "connecting", notes: new Map() };
      const watchers = new Set<(current: NoteBook) => void>();

      const publish = (next: NoteBook) => {
        book = next;
        for (const watcher of watchers) {
          watcher(book);
        }
      };

      const put = (record: NoteRecord) => {
        records.set(record.id, record);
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

      /** One attempt. `undefined` means nobody knows whether it was applied. */
      const attempt = (id: string, write: NoteWrite) =>
        server.api.notes.write({ params: { id }, payload: write }).pipe(
          Effect.timeout("30 seconds"),
          Effect.map(
            (receipt) => (record: NoteRecord) => confirmed(record, receipt)
          ),
          Effect.catchTag("WriteRefused", ({ reason }) =>
            Effect.succeed((record: NoteRecord) => refused(record, reason))
          ),
          Effect.catchCause(() => Effect.succeed(undefined))
        );

      const deliver = Effect.fn("NoteSync.deliver")(function* (
        id: string,
        write: NoteWrite
      ) {
        let retryIn = FIRST_RETRY_MILLIS;
        while (true) {
          const settle = yield* attempt(id, write);
          if (settle) {
            newerThanSnapshot.add(id);
            change(id, settle);
            return;
          }
          change(id, stalled);
          yield* wait(retryIn);
          retryIn = Math.min(retryIn * 2, LONGEST_RETRY_MILLIS);
        }
      });

      /** Sends one note until nothing about it is left to send. */
      const sendAll = Effect.fn("NoteSync.sendAll")(function* (id: string) {
        while (true) {
          const record = records.get(id);
          const due = record && dueAt(record);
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
          const { sending } = change(id, (current) =>
            startWrite(current, crypto.randomUUID())
          );
          if (sending) {
            yield* deliver(id, sending);
          }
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
          if (record?.sending || (record && dueAt(record) !== undefined)) {
            urgent.add(waiting);
          }
        }
        fork(nudge.release);
      };

      const receive = (event: LiveEvent) => {
        if (event._tag === "NoteWritten") {
          change(event.note.id, (record) => heard(record, event.note));
          return;
        }
        const present = new Set(event.notes.map(({ id }) => id));
        for (const [id, record] of records) {
          if (present.has(id) || newerThanSnapshot.has(id)) {
            continue;
          }
          // Gone from the server. Text it never got stays here.
          if (record.unconfirmed) {
            records.set(id, { ...record, saved: undefined });
          } else {
            records.delete(id);
          }
        }
        for (const note of event.notes) {
          const record = records.get(note.id) ?? emptyRecord(note.id);
          records.set(note.id, heard(record, note));
        }
        publish({
          connection: "live",
          notes: new Map(
            Array.from(records, ([id, record]) => [id, toLocalNote(record)])
          ),
        });
        fork(nudge.release);
      };

      yield* server
        .live({
          connecting: Effect.sync(() => newerThanSnapshot.clear()),
          lost: Effect.gen(function* () {
            if (book.connection === "live") {
              publish({ ...book, connection: "lost" });
            }
            const signIn = yield* browser.checkSignIn;
            if (signIn === "expired") {
              publish({ ...book, connection: "signedOut" });
            } else if (
              signIn === "current" &&
              book.connection === "signedOut"
            ) {
              publish({ ...book, connection: "lost" });
            }
          }),
        })
        .pipe(
          Stream.runForEach((event) => Effect.sync(() => receive(event))),
          Effect.forkScoped
        );

      // The page may never run again once it is hidden.
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          const flushHidden = () => {
            if (document.visibilityState === "hidden") {
              flush();
            }
          };
          document.addEventListener("visibilitychange", flushHidden);
          return flushHidden;
        }),
        (flushHidden) =>
          Effect.sync(() =>
            document.removeEventListener("visibilitychange", flushHidden)
          )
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
        discard: (id) => change(id, discarded),
        edit: (id, text) => {
          change(id, (record) => typed(record, text, Date.now()));
          send(id);
        },
        flush,
        get: (id) => book.notes.get(id),
      };
    })
  );
}
