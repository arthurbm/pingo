import type { LocalNote } from "./note-record.ts";

/** Every **Note** by its last edit. A **Draft** is not one yet. */
export const newestFirst = (notes: Iterable<LocalNote>) =>
  Array.from(notes)
    .filter(({ draft }) => !draft)
    .sort((a, b) => b.editedAt - a.editedAt || a.id.localeCompare(b.id));
