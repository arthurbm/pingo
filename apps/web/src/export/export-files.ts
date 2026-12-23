import type { LifecycleState, Note, OwnerExport } from "@pingo/domain";
import { lifecycleOf } from "@pingo/domain";
import { fileNames } from "./file-name.ts";
import type { FileToZip } from "./zip.ts";

const TEXT = /\S.*/u;

const dateOf = (millis: number) => new Date(millis).toISOString();

/**
 * One Markdown file for each **Note**, with its text and nothing else, and one
 * JSON file with the rest. The JSON comes first and says which file is whose.
 */
export const exportFiles = (
  { collections, labels, notes, pins, trash }: OwnerExport,
  {
    empty,
    now,
    places,
  }: {
    /** What to call one without any words. */
    readonly empty: string;
    readonly now: number;
    /** The folder of each state, in the person's language. */
    readonly places: Record<LifecycleState, string>;
  }
): readonly FileToZip[] => {
  const nameFor = fileNames();
  const files = [...notes, ...trash].map((note: Note) => ({
    note,
    path: nameFor(places[lifecycleOf(note)], [
      note.title,
      TEXT.exec(note.body)?.[0] ?? "",
      empty,
    ]),
  }));
  const metadata = {
    collections: collections.map(
      ({ color, favorite, icon, id, name, symbol }) => ({
        color,
        favorite: favorite ?? false,
        icon: symbol ?? icon,
        id,
        name,
      })
    ),
    exportedAt: dateOf(now),
    format: "pingo-export",
    labels,
    notes: files.map(({ note, path }) => {
      const pin = pins.indexOf(note.id) + 1;
      return {
        collection: note.collection,
        editedAt: dateOf(note.editedAt),
        ...(note.eraseAt === undefined
          ? {}
          : { eraseAt: dateOf(note.eraseAt) }),
        file: path,
        id: note.id,
        labels: note.labels ?? [],
        // Its place among the pinned ones, from 1.
        ...(pin === 0 ? {} : { pin }),
        state: lifecycleOf(note),
        title: note.title,
      };
    }),
    version: 1,
  };
  return [
    {
      changedAt: now,
      path: "pingo.json",
      text: `${JSON.stringify(metadata, null, 2)}\n`,
    },
    ...files.map(({ note, path }) => ({
      changedAt: note.editedAt,
      path,
      text: note.body,
    })),
  ];
};
