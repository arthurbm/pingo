import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { LabelsButton } from "#labels/labels-button";
import { DestinationPicker } from "./destination-picker.ts";
import { NewNoteBy } from "./keeping.ts";
import { NewNoteButton } from "./new-note-button.ts";
import { NotePaused } from "./note-paused.ts";
import { PausedNote } from "./paused-note.ts";
import { UndoMove } from "./undo-move.ts";

/** What an editor passes on to whoever arranges the screen. */
export const noteDockEvents = {
  AskedNewNote: { by: NewNoteBy },
  /** They came back to a **Note** visible at work and want another place. */
  AskedPrivateNote: {},
};
const NoteDockMessage = UiSchema.TaggedEnum(noteDockEvents);
const NoteDockEvents = UiSchema.TaggedEnum(noteDockEvents);

/**
 * Under the text: where the **Note** goes and **+**, or the question that
 * pauses it.
 */
export const NoteDock = Html.component({
  events: NoteDockEvents,
  message: NoteDockMessage,
  model: Schema.Null,
  name: "NoteDock",
  props: Schema.Struct({ id: Schema.String }),
  queries: {
    paused: { args: ({ props }) => ({ id: props.id }), query: NotePaused },
  },
})
  .make({
    init: () => null,
    update: {
      AskedNewNote: ($, { by }) => $.emit(NoteDockEvents.AskedNewNote({ by })),
      AskedPrivateNote: ($) => $.emit(NoteDockEvents.AskedPrivateNote()),
    },
    view: (h) => {
      const { id } = h.props;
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
            h.div
              .class("flex-none md:hidden")
              .children(
                NewNoteButton(h, NoteDockMessage.AskedNewNote({ by: "tap" }))
              )
        );
    },
  })
  .pipe(Component.provide(NotePaused.layer));
