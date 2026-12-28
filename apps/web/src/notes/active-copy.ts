import type { Note, Pins } from "@pingo/domain";
import type { DBSchema, IDBPDatabase } from "idb";
import { openDB } from "idb";

/**
 * A copy of the active **Notes** on a personal browser, so that the grid shows
 * at once, also without a connection. The server's snapshot always replaces it.
 * See ADR 0012. It has a database of its own, because a new version of the one
 * with unsent text would lock out a window that is still open.
 */

const NAME = "pingo-active";
/** Opening the app never waits longer than this for it. */
const OPEN_MILLIS = 1000;
/** Changes that come together are kept together. */
const PAUSE_MILLIS = 1000;

export interface ActiveCopy {
  readonly notes: readonly Note[];
  readonly pins: Pins;
}

interface ActiveDatabase extends DBSchema {
  notes: {
    indexes: { owner: string };
    key: [string, string];
    value: { readonly note: Note; readonly id: string; readonly owner: string };
  };
  /** What is said of all of them together. */
  overall: {
    key: string;
    value: {
      /** The login expired, so nothing shows until its owner is back. */
      readonly hidden: boolean;
      readonly owner: string;
      readonly pins: Pins;
    };
  };
}

const STORES = ["notes", "overall"] as const;

const open = (onClose: () => void = () => undefined) =>
  openDB<ActiveDatabase>(NAME, 1, {
    blocking: (_current, _next, event) => {
      (event.target as IDBDatabase).close();
      onClose();
    },
    terminated: onClose,
    upgrade: (database) => {
      database
        .createObjectStore("notes", { keyPath: ["owner", "id"] })
        .createIndex("owner", "owner");
      database.createObjectStore("overall", { keyPath: "owner" });
    },
  });

const late = () =>
  new Promise<undefined>((resolve) => {
    setTimeout(resolve, OPEN_MILLIS);
  });

const read = async (owner: string): Promise<ActiveCopy | undefined> => {
  const database = await open();
  const reading = database.transaction(STORES, "readonly");
  const [rows, overall] = await Promise.all([
    reading.objectStore("notes").index("owner").getAll(owner),
    reading.objectStore("overall").get(owner),
  ]);
  database.close();
  return overall && !overall.hidden
    ? { notes: rows.map(({ note }) => note), pins: overall.pins }
    : undefined;
};

/** What this owner had here. Nothing if the device is slow or refuses. */
export const readActive = (owner: string) =>
  Promise.race([read(owner), late()]).catch(() => undefined);

/** Owners whose copy was removed. This window keeps nothing of them again. */
const forgotten = new Set<string>();
let everyoneForgotten = false;
const isForgotten = (owner: string) =>
  everyoneForgotten || forgotten.has(owner);

/** Removes the copy of one owner, or of everyone. */
export const forgetActive = async (owner?: string) => {
  if (owner === undefined) {
    everyoneForgotten = true;
  } else {
    forgotten.add(owner);
  }
  const databases = await indexedDB.databases();
  if (!databases.some(({ name }) => name === NAME)) {
    return;
  }
  const database = await open();
  const change = database.transaction(STORES, "readwrite");
  const notes = change.objectStore("notes");
  const overall = change.objectStore("overall");
  if (owner === undefined) {
    await Promise.all([notes.clear(), overall.clear(), change.done]);
  } else {
    const rows = await notes.index("owner").getAllKeys(owner);
    await Promise.all([
      ...rows.map((row) => notes.delete(row)),
      overall.delete(owner),
      change.done,
    ]);
  }
  database.close();
};

const isSame = (a: Note | undefined, b: Note) =>
  a === b ||
  (a !== undefined &&
    a.revision === b.revision &&
    a.editedAt === b.editedAt &&
    a.collection === b.collection &&
    a.title === b.title &&
    a.body === b.body &&
    JSON.stringify(a.labels) === JSON.stringify(b.labels));

export interface ActiveKeeper {
  /** Writes what waits now. */
  readonly flush: () => void;
  /** Shows nothing at the next openings, until `keep` is called again. */
  readonly hide: () => void;
  /** Keeps what `current` says in a moment. */
  readonly keep: (current: () => ActiveCopy) => void;
}

/** Follows the active **Notes** of an owner, and writes only what changed. */
export const makeActiveKeeper = (
  owner: string,
  before: ActiveCopy | undefined
): ActiveKeeper => {
  /** What the device has. `undefined` for a row that nobody read. */
  const kept = new Map<string, Note | undefined>(
    before?.notes.map((note) => [note.id, note])
  );
  /** Whether the device may have rows that this window does not know. */
  let isUnread = before === undefined;
  let waiting: (() => ActiveCopy) | undefined;
  let hiding = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let connection: Promise<IDBPDatabase<ActiveDatabase>> | undefined;
  let writing: Promise<unknown> = Promise.resolve();

  const change = async () => {
    connection ??= open(() => {
      connection = undefined;
    });
    const database = await connection;
    // Asked last, right before the change begins.
    return isForgotten(owner)
      ? undefined
      : database.transaction(STORES, "readwrite");
  };

  const write = async ({ notes, pins }: ActiveCopy) => {
    const changing = await change();
    if (!changing) {
      return;
    }
    const rows = changing.objectStore("notes");
    if (isUnread) {
      for (const [, id] of await rows.index("owner").getAllKeys(owner)) {
        kept.set(id, kept.get(id));
      }
      isUnread = false;
    }
    const active = new Set(notes.map(({ id }) => id));
    const gone = [...kept.keys()].filter((id) => !active.has(id));
    const changed = notes.filter((note) => !isSame(kept.get(note.id), note));
    const work: Promise<unknown>[] = [
      ...gone.map((id) => rows.delete([owner, id])),
      ...changed.map((note) => rows.put({ id: note.id, note, owner })),
      changing.objectStore("overall").put({ hidden: false, owner, pins }),
    ];
    changing.commit();
    await Promise.all([...work, changing.done]);
    for (const id of gone) {
      kept.delete(id);
    }
    for (const note of changed) {
      kept.set(note.id, note);
    }
  };

  const hideNow = async () => {
    const changing = await change();
    const rows = changing?.objectStore("overall");
    const overall = await rows?.get(owner);
    if (rows && overall) {
      await rows.put({ ...overall, hidden: true });
    }
    await changing?.done;
  };

  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    const current = waiting;
    const hides = hiding;
    waiting = undefined;
    hiding = false;
    if (!(current || hides)) {
      return;
    }
    // The server has all of this, so what fails is only slower next time.
    writing = writing
      .then(() => (current ? write(current()) : hideNow()))
      .catch(() => {
        connection = undefined;
        isUnread = true;
      });
  };

  return {
    flush,
    hide: () => {
      waiting = undefined;
      hiding = true;
      flush();
    },
    keep: (current) => {
      waiting = current;
      timer ??= setTimeout(flush, PAUSE_MILLIS);
    },
  };
};
