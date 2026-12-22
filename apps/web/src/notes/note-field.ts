import { isBlank } from "@pingo/domain";
import { Effect, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import { pingo } from "#mascot/pingo";
import { LateText } from "./late-text.ts";
import { NoteSync } from "./note-sync.ts";
import { moveOffset } from "./text-change.ts";
import { Whereabouts } from "./whereabouts.ts";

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

const sibling = (node: HTMLTextAreaElement, field: "body" | "title") =>
  node
    .closest("form")
    ?.querySelector<HTMLTextAreaElement>(`textarea[name=${field}]`);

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
      /** Each new number above zero gives this field the cursor. */
      focus: Schema.Number,
      id: Schema.String,
    },
  },
  (node: HTMLTextAreaElement, { field, id }, changes) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const late = yield* LateText;
        const sync = yield* NoteSync;
        const whereabouts = yield* Whereabouts;
        const show = () => {
          const text = sync.get(id)?.[field];
          if (text !== undefined && text !== node.value) {
            adopt(node, text);
          }
        };
        const onMoved = () => {
          if (document.activeElement === node) {
            whereabouts.moveCaret(id, {
              end: node.selectionEnd,
              field,
              scroll: node.scrollTop,
              start: node.selectionStart,
            });
          }
        };
        const onInput = (event: Event) => {
          if (whereabouts.isPaused(id)) {
            // Read-only already stops the keyboard. This stops anything else.
            node.value = sync.get(id)?.[field] ?? "";
            return;
          }
          const before = sync.get(id)?.[field] ?? "";
          if (before === "" && late.repeats(event, node.value)) {
            node.value = "";
            return;
          }
          whereabouts.wrote();
          sync.edit(id, { [field]: node.value });
          // The browser tells of the caret later, and this editor may close first.
          onMoved();
          pingo.typed({
            blank: isBlank(sync.get(id) ?? { body: "", title: "" }),
          });
        };
        const onCompositionEnd = ({ data }: CompositionEvent) => {
          // Only a word this note really kept can be a repetition elsewhere.
          if (data !== "" && node.value.includes(data)) {
            late.finished(data);
          }
        };
        /** The first focus gives back the caret of an editor that was closed. */
        const takeCursor = () => {
          const caret = whereabouts.caretOf(id);
          const target =
            caret?.field === "title" ? sibling(node, "title") : node;
          if (caret && target) {
            target.setSelectionRange(caret.start, caret.end);
          }
          (target ?? node).focus({ preventScroll: caret !== undefined });
          if (caret && target) {
            target.scrollTop = caret.scroll;
          }
        };
        /** Whether this is the field that gets the cursor. */
        let wanted = false;
        const pause = () => {
          const paused = whereabouts.isPaused(id);
          if (paused === node.readOnly) {
            return;
          }
          node.readOnly = paused;
          if (paused) {
            // Also puts the phone's keyboard away.
            node.blur();
          }
        };
        const onKeyDown = (event: KeyboardEvent) => {
          // The Enter that ends a composition belongs to the keyboard.
          if (
            field === "title" &&
            event.key === "Enter" &&
            !event.isComposing
          ) {
            event.preventDefault();
            sibling(node, "body")?.focus();
          }
        };

        yield* Effect.acquireRelease(
          Effect.sync(() => {
            show();
            pause();
            node.addEventListener("input", onInput);
            node.addEventListener("compositionend", onCompositionEnd);
            node.addEventListener("keydown", onKeyDown);
            node.addEventListener("scroll", onMoved);
            document.addEventListener("selectionchange", onMoved);
            return whereabouts.onGoOn(() => {
              pause();
              if (wanted) {
                takeCursor();
              }
            });
          }),
          (stop) =>
            Effect.sync(() => {
              stop();
              node.removeEventListener("input", onInput);
              node.removeEventListener("compositionend", onCompositionEnd);
              node.removeEventListener("keydown", onKeyDown);
              node.removeEventListener("scroll", onMoved);
              document.removeEventListener("selectionchange", onMoved);
              sync.flush(id);
            })
        );

        // The text area works now. Nothing else had to wait for his face.
        pingo.startMotion();

        yield* sync.changes.pipe(
          // Reads the latest text: this element may predate the last keystroke.
          Stream.runForEach(() => Effect.sync(show)),
          Effect.forkScoped
        );

        yield* whereabouts.pausedChanges(id).pipe(
          Stream.runForEach(() => Effect.sync(pause)),
          Effect.forkScoped
        );

        let opened = false;
        return changes.pipe(
          Stream.map(({ focus }) => focus),
          Stream.changes,
          Stream.tap((focus) =>
            Effect.sync(() => {
              wanted = focus > 0;
              if (!wanted) {
                sync.flush(id);
              } else if (whereabouts.isPaused(id)) {
                // The cursor waits for the answer.
                opened = true;
              } else if (opened) {
                node.focus({ preventScroll: true });
              } else {
                opened = true;
                takeCursor();
              }
            })
          ),
          Stream.drain
        );
      })
    )
);
