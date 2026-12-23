import { Schema } from "effect";
import { Collection } from "./collections.ts";
import { LabelName } from "./labels.ts";
import { Note, NoteId } from "./notes.ts";

/**
 * Everything an owner takes along when they leave, or keeps as a backup. The
 * app makes the file from it, so that the server never has to hold one.
 */
export const OwnerExport = Schema.Struct({
  collections: Schema.Array(Collection),
  labels: Schema.Array(LabelName),
  /** The archived ones too. */
  notes: Schema.Array(Note),
  /** The pinned **Notes**, in the order set by hand. */
  pins: Schema.Array(NoteId),
  /** Empty unless asked for. */
  trash: Schema.Array(Note),
});
export type OwnerExport = typeof OwnerExport.Type;
