import { Effect, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { whyNot } from "#failure";
import { NoteSync } from "#notes/note-sync";
import { sendUnsent, unsentIn } from "#notes/send-unsent";
import { Server } from "#server";
import { text } from "#text";
import { exportFiles } from "./export-files.ts";
import { zip } from "./zip.ts";

/** How the last try went. */
export const ExportOutcome = UiSchema.TaggedEnum({
  Failed: { why: Schema.String },
  /** There was nothing to put in a file. */
  Nothing: {},
  Ready: {
    count: Schema.Number,
    /** **Notes** with text that only this browser has, so not in the file. */
    unsent: Schema.Number,
  },
});

/** The browser may still read it a while after the click. */
const KEEP_MILLIS = 60_000;

const download = (name: string, file: Blob) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), KEEP_MILLIS);
};

/** The day here, such as `2026-12-22`. */
const today = (now: Date) =>
  [
    now.getFullYear(),
    ...[now.getMonth() + 1, now.getDate()].map((part) =>
      String(part).padStart(2, "0")
    ),
  ].join("-");

/**
 * Makes the file in the page, from what the server has. It sends the last text
 * of this browser first, and says what could not be sent.
 */
export class ExportNotes extends Command.Service<ExportNotes>()(
  "export/ExportNotes",
  { args: { trash: Schema.Boolean }, success: ExportOutcome }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const { api } = yield* Server;
      const sync = yield* NoteSync;
      return Effect.fnUntraced(
        function* ({ trash }) {
          yield* sendUnsent(sync);
          const exported = yield* api.export
            .all({ query: trash ? { trash: "true" } : {} })
            .pipe(Effect.timeout("60 seconds"));
          const unsent = unsentIn(sync.current()).length;
          const count = exported.notes.length + exported.trash.length;
          if (count === 0 && unsent === 0) {
            return ExportOutcome.Nothing();
          }
          const now = new Date();
          download(
            `pingo-${today(now)}.zip`,
            zip(
              exportFiles(exported, {
                empty: text.emptyNote,
                now: now.getTime(),
                places: {
                  active: text.notes,
                  archived: text.archive,
                  trashed: text.trash,
                },
              })
            )
          );
          return ExportOutcome.Ready({ count, unsent });
        },
        Effect.catch((error) =>
          Effect.succeed(ExportOutcome.Failed({ why: whyNot(error) }))
        )
      );
    })
  );
}
