import type { DBSchema, IDBPDatabase } from "idb";
import { openDB } from "idb";
import { forgetActive } from "./active-copy.ts";
import type { LastPlace } from "./last-place.ts";
import type { NoteRecord } from "./note-record.ts";
import { isUnsent } from "./note-record.ts";

const NAME = "pingo";
/** A database that takes longer is treated as unavailable. */
const OPEN_MILLIS = 3000;

interface Kept {
  /**
   * Of the row. A window has its own for each note, see `NoteStore`. An app from
   * before used the ID of the note, which is in the record.
   */
  readonly id: string;
  readonly owner: string;
  /** The window that answers for the record. See `claim`. */
  readonly page: string;
}

export interface NoteDatabase extends DBSchema {
  notes: {
    indexes: { owner: string };
    key: [string, string];
    value: Kept & { readonly record: NoteRecord };
  };
  places: {
    key: string;
    value: Omit<Kept, "id"> & { readonly place: LastPlace };
  };
}

/** What `NoteStore` keeps on a personal browser. */
export const openDatabase = (onClose: () => void) => {
  const opening = openDB<NoteDatabase>(NAME, 1, {
    blocking: (_current, _next, event) => {
      // A newer window needs to upgrade. The next write here opens it again.
      (event.target as IDBDatabase).close();
      onClose();
    },
    terminated: onClose,
    upgrade: (database) => {
      database
        .createObjectStore("notes", { keyPath: ["owner", "id"] })
        .createIndex("owner", "owner");
      database.createObjectStore("places", { keyPath: "owner" });
    },
  });
  return new Promise<IDBPDatabase<NoteDatabase>>((resolve, reject) => {
    setTimeout(() => reject(new Error("IndexedDB is slow")), OPEN_MILLIS);
    opening.then(resolve, reject);
  });
};

let erased = false;
/** Whether this window may keep nothing more. See `forgetAllNotes`. */
export const isErased = () => erased;

/** Removes what `goes`, of everyone or of one owner only. */
const forget = async (
  goes: (kept: NoteDatabase["notes"]["value"]) => boolean,
  only?: string
) => {
  // One failing must not spare the other.
  const active = forgetActive(only);
  await forgetUnsent(goes, only).finally(() => active);
};

const forgetUnsent = async (
  goes: (kept: NoteDatabase["notes"]["value"]) => boolean,
  only?: string
) => {
  const databases = await indexedDB.databases();
  if (!databases.some(({ name }) => name === NAME)) {
    return;
  }
  const database = await openDatabase(() => undefined);
  const change = database.transaction(["notes", "places"], "readwrite");
  const notes = change.objectStore("notes");
  const places = change.objectStore("places");
  const kept = await (only === undefined
    ? notes.getAll()
    : notes.index("owner").getAll(only));
  await Promise.all([
    ...kept.filter(goes).map(({ id, owner }) => notes.delete([owner, id])),
    only === undefined ? places.clear() : places.delete(only),
    change.done,
  ]);
  database.close();
};

/**
 * Removes what a browser may not hold once it stops being personal. Text the
 * server never got stays, unread, because this is its only copy. With an owner,
 * only what is theirs goes.
 */
export const forgetSentNotes = (owner?: string) =>
  forget(({ record }) => !isUnsent(record), owner);

/** Removes everything of an owner from a browser that somebody else uses now. */
export const forgetNotesOf = (owner: string) => forget(() => true, owner);

/**
 * Removes everything of an owner who ended this browser's access, and keeps
 * this window from writing what it still holds. Unsent text of anyone else
 * stays, as in `forgetSentNotes`.
 */
export const forgetAllNotes = (ended: string) => {
  erased = true;
  return forget(({ owner, record }) => owner === ended || !isUnsent(record));
};
