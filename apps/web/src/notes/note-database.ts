import type { DBSchema, IDBPDatabase } from "idb";
import { openDB } from "idb";
import type { LastPlace } from "./last-place.ts";
import type { NoteRecord } from "./note-record.ts";
import { isUnsent } from "./note-record.ts";

const NAME = "pingo";
/** A database that takes longer is treated as unavailable. */
const OPEN_MILLIS = 3000;

interface Kept {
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

const forget = async (
  goes: (kept: NoteDatabase["notes"]["value"]) => boolean
) => {
  const databases = await indexedDB.databases();
  if (!databases.some(({ name }) => name === NAME)) {
    return;
  }
  const database = await openDatabase(() => undefined);
  const change = database.transaction(["notes", "places"], "readwrite");
  const notes = change.objectStore("notes");
  const kept = await notes.getAll();
  await Promise.all([
    ...kept.filter(goes).map(({ id, owner }) => notes.delete([owner, id])),
    change.objectStore("places").clear(),
    change.done,
  ]);
  database.close();
};

/**
 * Removes what a browser may not hold once it stops being personal. Text the
 * server never got stays, unread, because this is its only copy.
 */
export const forgetSentNotes = () => forget(({ record }) => !isUnsent(record));

/**
 * Removes everything of an owner who ended this browser's access, and keeps
 * this window from writing what it still holds. Unsent text of anyone else
 * stays, as in `forgetSentNotes`.
 */
export const forgetAllNotes = (ended: string) => {
  erased = true;
  return forget(({ owner, record }) => owner === ended || !isUnsent(record));
};
