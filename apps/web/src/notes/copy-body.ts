import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { NoteSync } from "./note-sync.ts";

/**
 * Puts the exact body of a **Note** in the clipboard. `refused` means that the
 * browser did not let it, and `gone` that the note is no longer here, which
 * leaves the clipboard as it was.
 */
export class CopyBody extends Command.Service<CopyBody>()("notes/CopyBody", {
  args: { id: Schema.String },
  success: Schema.Literals(["copied", "gone", "refused"]),
}) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => ({ id }) => {
      const note = sync.get(id);
      if (!note) {
        return Effect.succeed("gone" as const);
      }
      // The clipboard needs the click or key, so nothing may come before this.
      return Effect.tryPromise(() =>
        navigator.clipboard.writeText(note.body)
      ).pipe(
        Effect.match({
          onFailure: () => "refused" as const,
          onSuccess: () => "copied" as const,
        })
      );
    })
  );
}
