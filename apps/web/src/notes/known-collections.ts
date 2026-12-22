import { Collection } from "@pingo/domain";
import { Schema } from "effect";

const KEY = "pingo-collections";

const Kept = Schema.fromJsonString(
  Schema.Struct({ collections: Schema.Array(Collection), owner: Schema.String })
);
const decode = Schema.decodeUnknownSync(Kept);
const encode = Schema.encodeSync(Kept);

/**
 * The owner's **Collections** as last heard of, so a personal browser can name
 * a destination offline. Not beside the notes in IndexedDB, because a new
 * version of that database would lock out a window that is still open.
 */
export const knownCollections = {
  forget: () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Storage is blocked, so nothing was kept.
    }
  },
  keep: (owner: string, collections: readonly Collection[]) => {
    try {
      localStorage.setItem(KEY, encode({ collections, owner }));
    } catch {
      // The names come back with the connection.
    }
  },
  of: (owner: string): readonly Collection[] => {
    try {
      const kept = decode(localStorage.getItem(KEY));
      return kept.owner === owner ? kept.collections : [];
    } catch {
      return [];
    }
  },
};
