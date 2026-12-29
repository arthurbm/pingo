import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { LabelsButton } from "#labels/labels-button";
import { CopyButton } from "./copy-button.ts";
import { DestinationPicker } from "./destination-picker.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { NotePaused } from "./note-paused.ts";
import { PausedNote } from "./paused-note.ts";
import { UndoMove } from "./undo-move.ts";

/** What an editor passes on to whoever arranges the screen. */
export const noteDockEvents = {
  /** They came back to a **Note** visible at work and want another place. */
  AskedPrivateNote: {},
};
const NoteDockMessage = UiSchema.TaggedEnum(noteDockEvents);
const NoteDockEvents = UiSchema.TaggedEnum(noteDockEvents);

/**
 * Under the text: where the **Note** goes and the way to copy it, or the
 * question that pauses it.
 */
export const NoteDock = Html.component({
  events: NoteDockEvents,
  message: NoteDockMessage,
  model: Schema.Null,
  name: "NoteDock",
  props: Schema.Struct({ id: Schema.String }),
  queries: {
    book: { args: () => ({}), query: LiveNotes },
    paused: { args: ({ props }) => ({ id: props.id }), query: NotePaused },
  },
})
  .make({
    init: () => null,
    update: {
      AskedPrivateNote: ($) => $.emit(NoteDockEvents.AskedPrivateNote()),
    },
    view: (h) => {
      const { id } = h.props;
      const body = bookOf(h.queries.book)?.notes.get(id)?.body ?? "";
      const paused = AsyncResult.getOrElse(h.queries.paused, () => false);
      return h.div
        .class(
          "flex flex-none flex-wrap gap-2.5 border-line border-t bg-tools px-3.5 pt-2.25 pb-[calc(0.625rem+env(safe-area-inset-bottom))] md:border-t-0 md:bg-transparent md:px-14 md:pt-1 md:pb-6"
        )
        .children(
          UndoMove(h, { props: { id } }),
          paused &&
            PausedNote(h, {
              onEmit: {
                AskedPrivateNote: () => NoteDockMessage.AskedPrivateNote(),
              },
              props: { id },
            }),
          !paused && DestinationPicker(h, { props: { id } }),
          !paused && LabelsButton(h, { props: { id, look: "dock" } }),
          !paused &&
            CopyButton(h, {
              props: { blank: body.trim() === "", id, look: "dock" },
            })
        );
    },
  })
  .pipe(Component.provide([LiveNotes.layer, NotePaused.layer]));
