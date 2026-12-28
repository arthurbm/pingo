import type {
  LabelNews,
  NewCollection,
  NoteLabelChange,
  NoteStateChange,
  PinPlace,
  Pins,
  RefusalReason,
} from "@pingo/domain";
import {
  Collection,
  isTrashed,
  labelKeyOf,
  placePin,
  TooManyAttempts,
} from "@pingo/domain";
import {
  Clock,
  Context,
  Effect,
  Equal,
  FiberSet,
  Latch,
  Layer,
  Queue,
  Schema,
  Stream,
} from "effect";
import { FetchHttpClient } from "effect/http";
import type { NoteEvent } from "#server";
import { Server } from "#server";
import { ThisBrowser } from "#this-browser";
import { isShared } from "./destination.ts";
import { knownCollections } from "./known-collections.ts";
import type {
  LabelEdit,
  LocalNote as Local,
  NoteChange,
  NoteRecord,
  Origin,
  Sending,
} from "./note-record.ts";
import {
  confirmed,
  detached,
  discarded,
  emptyRecord,
  gone,
  heard,
  isArchived,
  isInTrash,
  isToTell,
  isUnsent,
  joined,
  LocalNote,
  labelChanged,
  labelled,
  labelsTold,
  moved,
  nextStep,
  putAway,
  refused,
  resumed,
  splitOff,
  stalled,
  startLabels,
  startMove,
  startWrite,
  takenBack,
  textOf,
  toLocalNote,
  told,
  toWrite,
  triedAgain,
  typed,
} from "./note-record.ts";
import { NoteStore } from "./note-store.ts";
import {
  goneAtWork,
  isAtRisk,
  leftOf,
  needsCollection,
  refusedAtWork,
  typedAtWork,
  withWayBackIn,
} from "./record-at-work.ts";

const FIRST_RETRY_MILLIS = 500;
const LONGEST_RETRY_MILLIS = 30_000;
/** How often text goes again after the owner reached a limit. */
const LIMIT_RETRY_MILLIS = 5 * 60_000;
/** Sending goes on if the device takes longer than this to keep the text. */
const STORE_MILLIS = 1000;

/** A work browser says that its access is about to end this long before. */
const WARNING_MILLIS = 10 * 60 * 1000;
/** How long leaving waits for the last moves to **Trash**. */
const FINISH_MILLIS = 4000;
/** How often a work browser with text left asks whether it has access again. */
const OVER_MILLIS = 5 * 60_000;
/** How often to compare the time. A timer alone stops while a computer sleeps. */
const CLOCK_MILLIS = 10_000;

/** Every **Note** this browser knows, and whether it is hearing about changes. */
export const NoteBook = Schema.Struct({
  /**
   * Where a **Restricted Session** stands. With `over` its time ended, and only
   * `left` is here. `checking` asks the server first, and shows nothing at all.
   * A personal browser is always `open`.
   */
  access: Schema.Literals(["open", "ending", "over", "checking"]),
  /** Every **Collection** this browser may know, the favorites first. */
  collections: Schema.Array(Collection),
  /** Whether the server's notes ever arrived, or this is only what was here. */
  complete: Schema.Boolean,
  /** Whether the active **Notes** are here, at least as last heard of. */
  copied: Schema.Boolean,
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
  /** Whether there is an **Inbox** here. A work browser is told of none. */
  inbox: Schema.Boolean,
  /**
   * Every **Label** that a person can choose or filter by, sorted. A work
   * browser has the ones of its **Notes** and is not told that there are more.
   */
  labels: Schema.Array(Schema.String),
  /** The last change of **Labels** was refused: the owner is at the limit. */
  labelsFull: Schema.Boolean,
  /** Text of a work browser that was not sent when its time ended. */
  left: Schema.Array(
    Schema.Struct({
      body: Schema.String,
      id: Schema.String,
      title: Schema.String,
    })
  ),
  /**
   * The server answered that too many requests came. It is there, and takes text
   * again after this many seconds. `null` without a limit.
   */
  limited: Schema.NullOr(Schema.Number),
  /** What a person finds in lists and by searching, the archive included. */
  notes: Schema.ReadonlyMap(Schema.String, LocalNote),
  /** The pinned **Notes** in the order set by hand. All of them are active. */
  pins: Schema.Array(Schema.String),
  /** What is in **Trash**. Always empty in a work browser. */
  trash: Schema.ReadonlyMap(Schema.String, LocalNote),
});
export type NoteBook = typeof NoteBook.Type;

/** How many seconds a limit on requests lasts, as the server says. */
const LimitSeconds = Schema.Number;

/** Why there is no new **Collection**. */
export const CollectionFailure = Schema.Union([
  Schema.Literals(["Failed", "Full"]),
  LimitSeconds,
]);
export type CollectionFailure = typeof CollectionFailure.Type;

/** Why a **Label** was not changed. `Taken` is a name that another one has. */
export const LabelFailure = Schema.Union([
  Schema.Literals(["Failed", "Gone", "Taken"]),
  LimitSeconds,
]);
export type LabelFailure = typeof LabelFailure.Type;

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

/** What the person did to a pin. `place` is `null` to take it off. */
interface PinEdit {
  readonly id: string;
  readonly place: PinPlace | null;
}

const sameNames = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((name, index) => name === b[index]);

/** Adds to the notes what follows from them: the **Labels** and the pins. */
const organized = (
  next: NoteBook,
  before: NoteBook,
  known: { readonly labels: readonly string[]; readonly pins: Pins },
  pinning: readonly PinEdit[]
): NoteBook => {
  const names = new Map(known.labels.map((name) => [labelKeyOf(name), name]));
  for (const note of next.notes.values()) {
    for (const name of note.labels) {
      const key = labelKeyOf(name);
      if (!names.has(key)) {
        names.set(key, name);
      }
    }
  }
  const labels = [...names.values()].sort((a, b) => a.localeCompare(b));
  let order = known.pins.notes;
  for (const { id, place } of pinning) {
    order = place
      ? placePin(order, id, place)
      : order.filter((other) => other !== id);
  }
  const pins = order.filter((id) => next.notes.get(id)?.archived === false);
  // The same list stays the same object, so that nothing is drawn for it.
  return {
    ...next,
    labels: sameNames(labels, before.labels) ? before.labels : labels,
    pins: sameNames(pins, before.pins) ? before.pins : pins,
  };
};

/** Whether two views of a **Note** say the same. The long texts go first. */
const isSame = (a: Local, b: Local) =>
  a.body === b.body &&
  a.title === b.title &&
  Equal.equals({ ...a, body: "", title: "" }, { ...b, body: "", title: "" });

/** Text that did not fit in its **Note** became one of its own. */
export interface Split {
  readonly copy: string;
  readonly of: string;
}

/**
 * The browser's copy of the owner's **Notes**, and the only code that speaks the
 * write protocol. An editor says what was typed. Saving, retrying, merging what
 * other browsers write and reconnecting happen here, whatever is on screen.
 */
export class NoteSync extends Context.Service<
  NoteSync,
  {
    /** The person leaves and knows what is lost, so nothing asks again. */
    readonly abandon: () => void;
    /** Moves a **Note** to the archive, where work sees it as before. */
    readonly archive: (id: string) => void;
    /** The current notes, then again after every change. */
    readonly changes: Stream.Stream<NoteBook>;
    /** Creates a **Collection** and returns its ID. It needs a connection. */
    readonly createCollection: (
      collection: NewCollection
    ) => Effect.Effect<string, CollectionFailure>;
    /** What `changes` last said. */
    readonly current: () => NoteBook;
    /**
     * Gives up text that has no way to the server and shows the saved one, if
     * there is one.
     */
    readonly discard: (id: string) => void;
    /**
     * Records what was typed or where it should go, at once. An unknown ID starts a **Draft**, which
     * becomes a **Note** at its first automatic save.
     */
    readonly edit: (id: string, change: NoteChange) => void;
    /**
     * Erases these from **Trash** for good, as they are now. It needs a
     * connection. All or none count as erased.
     */
    readonly erase: (ids: readonly string[]) => Effect.Effect<void, "Failed">;
    /**
     * Keeps on the device and sends what is waiting, without the usual pauses.
     * All notes by default.
     */
    readonly flush: (id?: string) => void;
    /**
     * Says at any time which **Note** holds the text of an editor that opened
     * `id` now. It changes the moment that text becomes a copy.
     */
    readonly follow: (id: string) => () => string;
    /**
     * What the person threw away and could still undo gets to **Trash** now. It
     * waits for the server, for a while. Before access ends, which would leave
     * those **Notes** where they were.
     */
    readonly finishThrowing: Effect.Effect<void>;
    /** One **Note**, even from **Trash**. */
    readonly get: (id: string) => Local | undefined;
    /**
     * Keeps everything on the device now. Only if it says `true` can the page
     * be left without losing text.
     */
    readonly keepAll: Effect.Effect<boolean>;
    /** Keeps this **Note** on the device while it is the open one. */
    readonly keepOpen: (id: string) => void;
    /**
     * Adds and takes away **Labels**, at once. A name that nobody used before
     * is a new one. The **Note** keeps at most `MAX_LABELS`.
     */
    readonly label: (id: string, edit: LabelEdit) => void;
    /**
     * The person can no longer undo throwing this **Note** away. See
     * `throwAway`.
     */
    readonly letGo: (id: string) => void;
    /** Hears each text that became a copy, at once. Returns how to stop. */
    readonly onSplit: (hear: (split: Split) => void) => () => void;
    /**
     * Pins a **Note** or moves its pin, at once. A work browser cannot. It is sent while this window is
     * open, and not kept for the next one.
     */
    readonly pin: (id: string, place: PinPlace) => void;
    /** Its **Notes** stay. It needs a connection, and so does `renameLabel`. */
    readonly removeLabel: (name: string) => Effect.Effect<void, LabelFailure>;
    readonly renameLabel: (
      from: string,
      to: string
    ) => Effect.Effect<void, LabelFailure>;
    /** Tries the device, the connection and every waiting write again now. */
    readonly retry: () => void;
    /**
     * Starts an empty **Note** in a work browser, in its only **Collection** if
     * there is just one.
     */
    readonly start: (id: string) => void;
    /**
     * Takes a **Note** out of **Trash** or the archive. `origin` is where an
     * undo puts it back, unless someone else may see it there. From **Trash** it
     * otherwise goes to the **Inbox**. Returns where it goes, or `undefined` if
     * it stays there: of **Trash**, a work browser only stops what did not leave
     * yet.
     */
    readonly takeBack: (
      id: string,
      origin?: Partial<Origin>
    ) => string | null | undefined;
    /** The person knows that this **Note** is a copy, or that it has one. */
    readonly tell: (id: string) => void;
    /**
     * Moves a **Note** to **Trash**, with everything written in it. A work
     * browser cannot take it out again, so there it only leaves with `letGo`.
     */
    readonly throwAway: (id: string) => void;
    readonly unpin: (id: string) => void;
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
        copied: false,
        connection: "connecting",
        device: deviceState(),
        inbox: browser.personal,
        labels: [],
        labelsFull: false,
        left: [],
        limited: null,
        notes: new Map(),
        pins: [],
        trash: new Map(),
      };
      let openId: string | undefined;
      const watchers = new Set<(current: NoteBook) => void>();

      /** What the server says of all **Notes** together. */
      let overall: { readonly labels: readonly string[]; readonly pins: Pins } =
        {
          labels: [],
          pins: { notes: [] },
        };
      /** Pins that the person moved and the server has not, in order. */
      const pinning: PinEdit[] = [];

      /** What the server has of the active **Notes**. */
      const activeNow = () => ({
        notes: Array.from(records.values()).flatMap(({ saved }) =>
          saved && !saved.archived && !isTrashed(saved) ? [saved] : []
        ),
        pins: overall.pins,
      });

      const publish = (next: NoteBook) => {
        // Each one is news. To find that out, the framework would read every
        // letter of what changed, at each key typed in a long **Note**.
        book = Equal.byReferenceUnsafe(organized(next, book, overall, pinning));
        if (browser.personal && book.complete && book.connection === "live") {
          store.keepActive(activeNow);
        }
        for (const watcher of watchers) {
          watcher(book);
        }
      };

      const setLimited = (limited: number | null) => {
        if (book.limited !== limited) {
          publish({ ...book, limited });
        }
      };

      const learn = (collections: readonly Collection[]) => {
        if (browser.personal) {
          knownCollections.keep(browser.owner, collections);
        }
        publish({ ...book, collections });
        if (!browser.personal) {
          for (const id of records.keys()) {
            change(id, (record) => withWayBackIn(record, collections));
          }
        }
      };

      /** An answer can arrive after the event of a later change. */
      const learnPins = (pins: Pins) => {
        const { revision = 0 } = overall.pins;
        if (pins.revision === undefined || pins.revision >= revision) {
          overall = { ...overall, pins };
        }
      };

      const isHidden = () =>
        book.access === "over" || book.access === "checking";
      /** Shows no **Note**, and only text that no server has. */
      const showLeft = (access: "checking" | "over") => {
        for (const [id, record] of records) {
          if (!isAtRisk(record)) {
            records.delete(id);
          }
        }
        overall = { labels: [], pins: { notes: [] } };
        pinning.length = 0;
        publish({
          ...book,
          access,
          collections: [],
          complete: false,
          copied: false,
          left:
            access === "over"
              ? Array.from(records.values(), (record) => ({
                  ...leftOf(record),
                  id: record.id,
                }))
              : [],
          notes: new Map(),
          trash: new Map(),
        });
      };

      const persist = (record: NoteRecord) =>
        store.keep(
          record.id,
          isUnsent(record) || isToTell(record) || record.id === openId
            ? record
            : undefined
        );

      /** Shows one note as it is now: in the lists, in **Trash** or nowhere. */
      const show = (id: string) => {
        if (book.access === "checking" || book.access === "over") {
          showLeft(book.access);
          return;
        }
        const record = records.get(id);
        const notes = new Map(book.notes);
        const trash = new Map(book.trash);
        const thrown = record !== undefined && isInTrash(record);
        (thrown ? notes : trash).delete(id);
        if (record && !(thrown && !browser.personal)) {
          (thrown ? trash : notes).set(id, toLocalNote(record));
        } else {
          notes.delete(id);
        }
        publish({ ...book, notes, trash });
      };

      const put = (record: NoteRecord) => {
        records.set(record.id, record);
        persist(record);
        show(record.id);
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

      /**
       * What the person decided about a note, which comes once and not letter by
       * letter. The device keeps it right away: Safari drops what a page still
       * had to keep when it goes away.
       */
      const decided = (
        id: string,
        transition: (record: NoteRecord) => NoteRecord
      ) => {
        const after = change(id, transition);
        store.flush();
        return after;
      };

      const isPrivateNow = (id: string | null) => isPrivate(book, id);
      const stepOf = (record: NoteRecord | undefined) =>
        record && (browser.personal || !needsCollection(record))
          ? nextStep(record, isPrivateNow)
          : undefined;
      const type = (id: string, what: NoteChange) =>
        change(id, (record) => {
          if (browser.personal) {
            return typed(record, what, now());
          }
          const [first, ...others] = book.collections;
          const only = others.length === 0 ? first?.id : undefined;
          return typedAtWork(record, what, now(), only);
        });

      /** Confirmed since this connection attempt began, so its snapshot may lack them. */
      const newerThanSnapshot = new Set<string>();
      /** The server said that these are not here any more. */
      const outOfReach = new Set<string>();
      /** Notes to send without waiting for a pause. */
      const urgent = new Set<string>();
      /** Notes that already have a sender, which keeps one write in flight. */
      const senders = new Set<string>();
      /** Cuts every wait short: a pause that ended early or a retry worth making now. */
      const nudge = Latch.makeUnsafe();
      const wait = (millis: number) =>
        Effect.raceFirst(Effect.sleep(millis), nudge.await);
      /** Closed while a work browser has no access. Nothing leaves then. */
      const allowed = Latch.makeUnsafe(true);

      const splits: Split[] = [];
      const splitWatchers = new Set<(split: Split) => void>();

      /** The server no longer has it, or no longer shows it here. */
      const drop = (id: string) => {
        const record = records.get(id);
        const left =
          record && (browser.personal ? gone(record) : goneAtWork(record));
        // Text the server never got stays here.
        if (left) {
          records.set(id, left);
          persist(left);
        } else {
          records.delete(id);
          store.keep(id, undefined);
        }
      };

      /**
       * What the server's answer to a write or a move changes here. A number is
       * how many seconds to wait because of a limit, and `undefined` means that
       * nobody knows whether it was applied.
       */
      type Settle = (() => void) | number | undefined;

      const settleWrite = (id: string, reason: RefusalReason) => {
        const record = records.get(id);
        if (!record?.sending) {
          return;
        }
        const copy = "copy" in reason && reason.copy ? reason.copy : undefined;
        if (copy) {
          const made = splitOff(record, copy, records.get(copy.id));
          put(made);
          if (made.wanted === undefined) {
            const split = { copy: copy.id, of: id };
            splits.push(split);
            for (const hear of splitWatchers) {
              hear(split);
            }
          }
          newerThanSnapshot.add(copy.id);
          send(copy.id);
        }
        const left = browser.personal
          ? refused(record, reason, isPrivateNow)
          : refusedAtWork(record, reason, crypto.randomUUID());
        if (left.saved || left.unconfirmed) {
          put(left);
        } else {
          // Nothing of it is left, here or on the server.
          records.delete(id);
          store.keep(id, undefined);
          show(id);
        }
      };

      /** One attempt to write. */
      const attempt = (id: string, write: Sending): Effect.Effect<Settle> =>
        server.api.notes
          .write({
            params: { id },
            payload: toWrite(write, records.get(id), now()),
          })
          .pipe(
            Effect.timeout("30 seconds"),
            Effect.map((receipt) => () => {
              change(id, (record) => confirmed(record, receipt));
            }),
            Effect.catchTag("WriteRefused", ({ reason }) =>
              Effect.succeed(() => settleWrite(id, reason))
            ),
            Effect.tapErrorTag("Unapproved", () => askStanding),
            Effect.catchTag("TooManyAttempts", ({ seconds }) =>
              Effect.succeed(seconds)
            ),
            Effect.catchCause(() => Effect.succeed(undefined))
          );

      const attemptMove = (
        id: string,
        payload: NoteStateChange
      ): Effect.Effect<Settle> =>
        server.api.notes.changeState({ params: { id }, payload }).pipe(
          Effect.timeout("30 seconds"),
          Effect.map((note) => () => {
            if (browser.personal || payload.state !== "trashed") {
              change(id, (record) => moved(record, note));
            } else {
              drop(id);
              show(id);
            }
          }),
          Effect.catchTag("WriteRefused", () =>
            Effect.succeed(() => {
              drop(id);
              show(id);
            })
          ),
          Effect.tapErrorTag("Unapproved", () => askStanding),
          Effect.catchTag("TooManyAttempts", ({ seconds }) =>
            Effect.succeed(seconds)
          ),
          // It leaves with the page, if the page closes right now.
          Effect.provideService(FetchHttpClient.RequestInit, {
            keepalive: true,
          }),
          Effect.catchCause(() => Effect.succeed(undefined))
        );

      const attemptLabels = (
        id: string,
        payload: NoteLabelChange
      ): Effect.Effect<Settle> =>
        server.api.notes.label({ params: { id }, payload }).pipe(
          Effect.timeout("30 seconds"),
          Effect.map((note) => () => {
            change(id, (record) => labelsTold(record, note));
          }),
          Effect.catchTag("WriteRefused", ({ reason }) =>
            Effect.succeed(() => {
              if (reason._tag === "LabelsFull") {
                change(id, (record) => labelsTold(record, undefined));
                publish({ ...book, labelsFull: true });
              } else if (browser.personal) {
                // It is in **Trash**, or gone for good. The live connection says
                // which, and nobody can label it there.
                change(id, (record) => ({
                  ...labelsTold(record, undefined),
                  labels: undefined,
                }));
              } else {
                drop(id);
                show(id);
              }
            })
          ),
          Effect.tapErrorTag("Unapproved", () => askStanding),
          Effect.catchTag("TooManyAttempts", ({ seconds }) =>
            Effect.succeed(seconds)
          ),
          Effect.catchCause(() => Effect.succeed(undefined))
        );

      /** What is under way. The text first: nothing else leaves until then. */
      const requestOf = ({ id, labelling, moving, sending }: NoteRecord) => {
        if (sending) {
          return () => attempt(id, sending);
        }
        if (moving) {
          return () => attemptMove(id, moving);
        }
        return labelling && (() => attemptLabels(id, labelling));
      };

      /** Repeats the same request until the server answers it. */
      const deliver = Effect.fn("NoteSync.deliver")(function* (
        id: string,
        request: () => Effect.Effect<Settle>
      ) {
        let retryIn = FIRST_RETRY_MILLIS;
        // It may be gone while it waits to try again.
        while (records.has(id)) {
          yield* allowed.await;
          const settle = yield* request();
          setLimited(typeof settle === "number" ? settle : null);
          if (typeof settle === "function") {
            newerThanSnapshot.add(id);
            settle();
            if (!browser.personal && outOfReach.has(id)) {
              // The news came first. The answer is from before it.
              drop(id);
              show(id);
            }
            return;
          }
          if (records.has(id)) {
            change(id, stalled);
          }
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
          const request = record && requestOf(record);
          if (request) {
            // Kept before it leaves. If the page dies before the answer, the
            // next one repeats this very request instead of a second one.
            yield* keptOnDevice;
            yield* deliver(id, request);
            continue;
          }
          const step = stepOf(record);
          if (step === undefined) {
            urgent.delete(id);
            senders.delete(id);
            return;
          }
          const pause = step.at - (yield* Clock.currentTimeMillis);
          if (pause > 0 && !urgent.has(id)) {
            yield* wait(pause);
            continue;
          }
          urgent.delete(id);
          const start = {
            labels: startLabels,
            state: startMove,
            text: startWrite,
          }[step.what];
          change(id, (current) => start(current, crypto.randomUUID()));
        }
      });

      const send = (id: string) => {
        if (!senders.has(id)) {
          senders.add(id);
          fork(sendAll(id));
        }
      };

      /** Whether what the server has of a **Note** is where the person put it. */
      const isInPlace = (id: string) => {
        const record = records.get(id);
        return (
          record === undefined ||
          (record.saved !== undefined &&
            (record.moving ?? record.wanted) === undefined)
        );
      };

      const attemptPin = ({ id, place }: PinEdit) =>
        (place
          ? server.api.notes.pin({ params: { id }, payload: place })
          : server.api.notes.unpin({ params: { id } })
        ).pipe(
          Effect.timeout("30 seconds"),
          Effect.map(learnPins),
          // It is not active any more, which took its pin.
          Effect.catchTag("WriteRefused", () => Effect.void),
          Effect.as(0),
          Effect.catchTag("TooManyAttempts", ({ seconds }) =>
            Effect.succeed(seconds * 1000)
          ),
          Effect.catchCause(() => Effect.succeed(undefined))
        );

      /** Sends the changes of pins one by one, as they were made. */
      const sendPins = Effect.gen(function* () {
        let retryIn = FIRST_RETRY_MILLIS;
        while (true) {
          const [edit] = pinning;
          if (!edit) {
            return;
          }
          // It may be on its way back from where an undo takes it.
          const pause = isInPlace(edit.id)
            ? yield* attemptPin(edit)
            : undefined;
          if (pause === 0) {
            pinning.shift();
            retryIn = FIRST_RETRY_MILLIS;
            publish(book);
            continue;
          }
          yield* wait(pause ?? retryIn);
          retryIn = Math.min(retryIn * 2, LONGEST_RETRY_MILLIS);
        }
      });

      const editPin = (edit: PinEdit) => {
        pinning.push(edit);
        publish(book);
        if (pinning.length === 1) {
          fork(sendPins);
        }
      };

      const flush = (id?: string) => {
        for (const waiting of id === undefined ? records.keys() : [id]) {
          const record = records.get(waiting);
          // What was typed during a write leaves right after it.
          if (record?.sending || stepOf(record) !== undefined) {
            urgent.add(waiting);
          }
        }
        store.flush();
        fork(nudge.release);
      };

      /** Everything as it is now, after more than one note changed. */
      const everything = () => {
        const notes = new Map<string, Local>();
        const trash = new Map<string, Local>();
        for (const [id, record] of records) {
          const thrown = isInTrash(record);
          if (!(thrown && !browser.personal)) {
            const before = (thrown ? book.trash : book.notes).get(id);
            const note = toLocalNote(record);
            // What was measured or read of the same one is still good.
            (thrown ? trash : notes).set(
              id,
              before && isSame(before, note) ? before : note
            );
          }
        }
        return { notes, trash };
      };

      /** A **Collection** is gone, if any. `learn` shows it. */
      const detachAll = (collection: string | undefined) => {
        if (collection === undefined) {
          return;
        }
        for (const record of records.values()) {
          const left = detached(record, collection);
          if (left !== record) {
            records.set(left.id, left);
            persist(left);
          }
        }
        book = { ...book, ...everything() };
      };

      /** Says it on every **Note** here, as the server did on its own. */
      const relabelAll = ({ removed, renamed }: LabelNews = {}) => {
        const from = renamed?.from ?? removed;
        if (from === undefined) {
          return;
        }
        for (const record of records.values()) {
          const next = labelChanged(record, { from, to: renamed?.to });
          if (next !== record) {
            records.set(next.id, next);
            persist(next);
          }
        }
        book = { ...book, ...everything() };
      };

      /** The server never heard of it, so not hearing of it says nothing. */
      const isNew = (id: string) => {
        const record = records.get(id);
        return record && !(record.saved || record.sending);
      };

      const takeSnapshot = (
        event: Extract<NoteEvent, { readonly _tag: "Snapshot" }>
      ) => {
        if (isHidden()) {
          // It has access again, to these. Text that waited goes on.
          publish({ ...book, access: "open", left: [] });
          allowed.openUnsafe();
        }
        overall = {
          labels: event.labels ?? [],
          pins: event.pins ?? { notes: [] },
        };
        learn(event.collections);
        outOfReach.clear();
        const all = [
          ...event.notes,
          ...(event.archive ?? []),
          ...(event.trash ?? []),
        ];
        const present = new Set(all.map(({ id }) => id));
        for (const id of [...records.keys()]) {
          if (!(present.has(id) || newerThanSnapshot.has(id) || isNew(id))) {
            drop(id);
          }
        }
        for (const note of all) {
          const record = records.get(note.id) ?? emptyRecord(note.id);
          const updated = heard(record, note);
          records.set(note.id, updated);
          persist(updated);
        }
        publish({
          ...book,
          complete: true,
          connection: "live",
          copied: true,
          limited: null,
          ...everything(),
        });
        fork(nudge.release);
      };

      const receive = (event: NoteEvent) => {
        if (event._tag === "NoteWritten") {
          outOfReach.delete(event.note.id);
          change(event.note.id, (record) => heard(record, event.note));
          return;
        }
        if (event._tag === "CollectionsChanged") {
          detachAll(event.removed);
          relabelAll(event.labels);
          overall = {
            ...overall,
            labels: event.labels?.all ?? overall.labels,
          };
          if (event.pins) {
            learnPins(event.pins);
          }
          learn(event.collections);
          return;
        }
        if (event._tag === "NoteRemoved") {
          const { archived, id, trashed } = event;
          const note = archived ?? trashed;
          if (note) {
            change(id, (record) => heard(record, note));
            // Text for it that waited has to find another place now.
            send(id);
          } else {
            outOfReach.add(id);
            drop(id);
            show(id);
          }
          return;
        }
        if (event._tag === "SessionChanged") {
          // A work browser has to ask before it shows anything again. A
          // personal one may hold text that is nowhere else, and asks too.
          if (!browser.personal) {
            showLeft("checking");
          }
          return;
        }
        takeSnapshot(event);
      };

      /** Takes in what an earlier window of this browser did not get to send. */
      const resume = (kept: readonly NoteRecord[]) => {
        for (const record of kept) {
          const here = records.get(record.id);
          const both =
            here && isUnsent(here)
              ? joined(here, record, now())
              : resumed(record, here);
          if (both) {
            // Even if it says nothing new: the row it came from goes with this.
            put(both);
            send(record.id);
            continue;
          }
          // Both windows wrote in the same note. This one's text goes on and
          // the other becomes a note of its own, so neither is lost.
          const id = crypto.randomUUID();
          change(id, (empty) => typed(empty, textOf(record), now()));
          send(id);
        }
      };
      store.watch({
        found: ({ records: kept }) => resume(kept),
        settled: () => publish({ ...book, device: deviceState() }),
      });
      const { active } = store.opened;
      if (active) {
        for (const note of active.notes) {
          records.set(note.id, heard(emptyRecord(note.id), note));
        }
        overall = { ...overall, pins: active.pins };
        publish({ ...book, copied: true, ...everything() });
      }
      resume(store.opened.records);

      /**
       * The login expired, so what is only here as a copy waits for its owner.
       * What this window heard from the server stays, as text does.
       */
      const hideCopy = () => {
        store.hideActive();
        if (book.complete) {
          return;
        }
        for (const [id, record] of records) {
          if (!(isUnsent(record) || isToTell(record) || id === openId)) {
            records.delete(id);
          }
        }
        overall = { labels: [], pins: { notes: [] } };
        publish({ ...book, copied: false, ...everything() });
      };

      const lost = () => {
        if (book.connection === "live" || book.connection === "connecting") {
          publish({ ...book, connection: "lost" });
        }
      };

      /**
       * Asks where a work browser stands, and hides everything if its access
       * ended. Only text that it did not send survives the end of the time.
       * Nothing survives an end that the owner chose.
       */
      const askStanding = Effect.gen(function* () {
        if (browser.personal) {
          return "unknown";
        }
        const standing = yield* browser.checkSignIn;
        if (!(standing === "over" || standing === "ended")) {
          return standing;
        }
        allowed.closeUnsafe();
        if (standing === "ended") {
          records.clear();
        }
        showLeft(standing === "over" ? "over" : "checking");
        if (records.size === 0) {
          // The first screen says what happened, and how to ask again.
          location.reload();
        }
        return standing;
      });
      /** Until it has access again. Whoever comes back to the page asks now. */
      const untilAllowed = Effect.gen(function* () {
        while (!(browser.personal || allowed.isOpen())) {
          if ((yield* askStanding) === "current") {
            allowed.openUnsafe();
            return;
          }
          yield* Effect.sleep(OVER_MILLIS);
        }
      });
      const restarts = yield* Queue.sliding<void>(1);

      yield* server
        .live({
          connecting: Effect.andThen(
            untilAllowed,
            Effect.sync(() => newerThanSnapshot.clear())
          ),
          lost: Effect.gen(function* () {
            lost();
            if (!browser.personal) {
              yield* askStanding;
              return;
            }
            const signIn = yield* browser.checkSignIn;
            if (signIn === "left" && (yield* keepAll)) {
              // Nothing of the owner stays on screen, and nothing is lost.
              location.replace("/");
              return;
            }
            const limit = typeof signIn === "number";
            setLimited(limit ? signIn : null);
            if (signIn === "expired") {
              hideCopy();
            }
            if (signIn !== "unknown" && !limit) {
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
            showLeft("over");
            if ((yield* askStanding) === "current") {
              publish({ ...book, access: "open", left: [], ...everything() });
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

      let abandoned = false;
      /** Asks before the page closes with text that is nowhere else. */
      const warn = (event: BeforeUnloadEvent) => {
        letAllGo();
        const asks = !abandoned && book.access !== "checking";
        if (asks && Array.from(records.values()).some(isAtRisk)) {
          event.preventDefault();
        }
      };
      /** Returns which ones. */
      const letAllGo = () => {
        const thrown = Array.from(records.values()).filter(
          ({ undoable }) => undoable
        );
        for (const { id } of thrown) {
          letGo(id);
        }
        return thrown.map(({ id }) => id);
      };
      const letGo = (id: string) => {
        if (records.get(id)?.undoable) {
          change(id, (record) => ({ ...record, undoable: undefined }));
          send(id);
        }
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
          if (!browser.personal) {
            window.addEventListener("beforeunload", warn, { signal });
          }
          window.addEventListener(
            "offline",
            () => {
              // An open socket can take minutes to notice.
              lost();
              setLimited(null);
              Queue.offerUnsafe(restarts, undefined);
            },
            { signal }
          );
          return listening;
        }),
        (listening) => Effect.sync(() => listening.abort())
      );

      /** Runs a change of **Labels** themselves, which needs the server. */
      const decide = <A>(
        request: Effect.Effect<A, { readonly _tag: string } | TooManyAttempts>
      ): Effect.Effect<void, LabelFailure> =>
        request.pipe(
          Effect.timeout("15 seconds"),
          Effect.asVoid,
          Effect.mapError((error): LabelFailure => {
            if (error instanceof TooManyAttempts) {
              return error.seconds;
            }
            switch (error._tag) {
              case "LabelGone":
                return "Gone";
              case "LabelTaken":
                return "Taken";
              default:
                return "Failed";
            }
          })
        );

      const watch = Stream.callback<NoteBook>(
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
      );

      return {
        abandon: () => {
          abandoned = true;
        },
        archive: (id) => {
          decided(id, (record) => putAway(record, "archived"));
          send(id);
        },
        changes: watch,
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
          Effect.mapError((error): CollectionFailure => {
            if (error._tag === "TooManyAttempts") {
              return error.seconds;
            }
            return error._tag === "CollectionsFull" ? "Full" : "Failed";
          })
        ),
        current: () => book,
        discard: (id) => {
          const left = change(id, (record) => discarded(record, isPrivateNow));
          if (left.saved || left.unconfirmed || left.sending) {
            send(id);
          } else {
            records.delete(id);
            store.keep(id, undefined);
            show(id);
          }
        },
        edit: (id, what) => {
          // The last key of an editor that is going away with its **Note**.
          if (!isHidden()) {
            type(id, what);
            send(id);
          }
        },
        erase: Effect.fn("NoteSync.erase")(function* (ids) {
          const notes = ids.flatMap((id) => {
            const { saved } = records.get(id) ?? {};
            return saved && isTrashed(saved)
              ? [{ id, revision: saved.revision }]
              : [];
          });
          if (notes.length < ids.length) {
            // Some did not get to the server's Trash yet.
            return yield* Effect.fail("Failed" as const);
          }
          yield* server.api.notes.erase({ payload: { notes } }).pipe(
            Effect.timeout("15 seconds"),
            Effect.mapError(() => "Failed" as const)
          );
          for (const { id, revision } of notes) {
            // It may have come back meanwhile. The server then kept it.
            if (records.get(id)?.saved?.revision === revision) {
              drop(id);
            }
          }
          publish({ ...book, ...everything() });
        }),
        finishThrowing: Effect.suspend(() => {
          const thrown = letAllGo();
          return watch.pipe(
            Stream.filter(() => !thrown.some((id) => records.has(id))),
            Stream.runHead,
            Effect.timeoutOption(FINISH_MILLIS),
            Effect.asVoid
          );
        }),
        flush,
        follow: (id) => {
          let next = splits.length;
          let here = id;
          return () => {
            for (const { copy, of } of splits.slice(next)) {
              here = of === here ? copy : here;
            }
            next = splits.length;
            return here;
          };
        },
        get: (id) => book.notes.get(id) ?? book.trash.get(id),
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
        label: (id, edit) => {
          decided(id, (record) => labelled(record, edit));
          if (book.labelsFull) {
            publish({ ...book, labelsFull: false });
          }
          send(id);
        },
        letGo,
        onSplit: (hear) => {
          splitWatchers.add(hear);
          return () => splitWatchers.delete(hear);
        },
        pin: (id, place) => {
          // An undo at work asks for it too, and there nobody pins.
          if (browser.personal) {
            editPin({ id, place });
          }
        },
        removeLabel: (name) =>
          decide(server.api.labels.remove({ payload: { name } })),
        renameLabel: (from, to) =>
          decide(server.api.labels.rename({ payload: { from, to } })),
        retry,
        start: (id) => {
          const [only, ...others] = book.collections;
          put(emptyRecord(id));
          if (only && others.length === 0) {
            type(id, { collection: only.id });
          }
        },
        takeBack: (id, { archived = false, collection = null } = {}) => {
          const known = records.get(id);
          const isShelved = known !== undefined && isArchived(known);
          // Work takes nothing out of **Trash**.
          if (!(browser.personal || known?.undoable || isShelved)) {
            return;
          }
          const back = isPrivateNow(collection) ? collection : null;
          const record = decided(id, (before) =>
            takenBack(before, { archived, collection: back }, now())
          );
          send(id);
          return toLocalNote(record).collection;
        },
        tell: (id) => {
          change(id, told);
        },
        throwAway: (id) => {
          const thrown = decided(id, (record) => putAway(record, "trashed"));
          if (!browser.personal && thrown.wanted) {
            change(id, (record) => ({ ...record, undoable: true }));
          }
          send(id);
        },
        unpin: (id) => editPin({ id, place: null }),
      };
    })
  );
}
