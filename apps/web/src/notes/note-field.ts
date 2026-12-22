import { Effect, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import { NoteSync } from "./note-sync.ts";
import { moveOffset } from "./text-change.ts";

/** Shows another browser's text without moving the caret or what is in view. */
const adopt = (node: HTMLTextAreaElement, text: string) => {
  const { scrollHeight, scrollTop, selectionEnd, selectionStart, value } = node;
  const start = moveOffset(value, text, selectionStart);
  const end = moveOffset(value, text, selectionEnd);
  node.value = text;
  node.setSelectionRange(start, end);
  // Text that grew above the caret pushes the lines in view down with it.
  const grewAbove = start !== selectionStart;
  node.scrollTop =
    scrollTop + (grewAbove ? node.scrollHeight - scrollHeight : 0);
};

const focusBody = (title: HTMLTextAreaElement) =>
  title
    .closest("form")
    ?.querySelector<HTMLTextAreaElement>("textarea[name=body]")
    ?.focus();

/**
 * Owns the native text area of a **Note**'s title or body. What is typed goes
 * straight to `NoteSync` and never through a render, because a controlled field
 * reverses text on some Android keyboards. Never give the element a `.value()`.
 */
export const NoteField = Mount.makeStream(
  "NoteField",
  {
    args: {
      field: Schema.Literals(["body", "title"]),
      /** Whether this field holds the cursor when its editor is on screen. */
      focused: Schema.Boolean,
      id: Schema.String,
    },
  },
  (node: HTMLTextAreaElement, { field, id }, changes) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const sync = yield* NoteSync;
        const show = () => {
          const text = sync.get(id)?.[field];
          if (text !== undefined && text !== node.value) {
            adopt(node, text);
          }
        };
        const onInput = () => sync.edit(id, { [field]: node.value });
        const onKeyDown = (event: KeyboardEvent) => {
          // The Enter that ends a composition belongs to the keyboard.
          if (
            field === "title" &&
            event.key === "Enter" &&
            !event.isComposing
          ) {
            event.preventDefault();
            focusBody(node);
          }
        };

        yield* Effect.acquireRelease(
          Effect.sync(() => {
            show();
            node.addEventListener("input", onInput);
            node.addEventListener("keydown", onKeyDown);
          }),
          () =>
            Effect.sync(() => {
              node.removeEventListener("input", onInput);
              node.removeEventListener("keydown", onKeyDown);
              sync.flush(id);
            })
        );

        yield* sync.changes.pipe(
          // Reads the latest text: this element may predate the last keystroke.
          Stream.runForEach(() => Effect.sync(show)),
          Effect.forkScoped
        );

        return changes.pipe(
          Stream.map(({ focused }) => focused),
          Stream.changes,
          Stream.tap((focused) =>
            Effect.sync(() => {
              if (focused) {
                node.focus({ preventScroll: true });
              } else {
                sync.flush(id);
              }
            })
          ),
          Stream.drain
        );
      })
    )
);
