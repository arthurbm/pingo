import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { text } from "#text";
import { DiscardButton } from "#work/discard-button";
import { CopyButton } from "./copy-button.ts";
import { DiscardText } from "./discard-text.ts";
import { Refusal } from "./note-record.ts";
import type { SaveStatus } from "./save-status.ts";

const RefusedNoteMessage = UiSchema.TaggedEnum({ ClickedUseSaved: {} });

const reasons: Record<Refusal, string> = {
  Full: text.refusedFull,
  NotFound: text.refusedNotFound,
  Paused: text.refusedPaused,
  Stale: text.refusedStale,
  TooLong: text.refusedTooLong,
};

const isRefusal = Schema.is(Refusal);

/** The refusal a status stands for, which needs the person to act. */
export const refusalOf = (status: SaveStatus): Refusal | undefined =>
  isRefusal(status) ? status : undefined;

/** Says why text was not saved and offers what to do with it. */
export const RefusedNote = Html.component({
  message: RefusedNoteMessage,
  model: Schema.Null,
  name: "RefusedNote",
  props: Schema.Struct({
    /** There, giving the text up is the only way to go on without it. */
    atWork: Schema.Boolean,
    id: Schema.String,
    reason: Refusal,
  }),
})
  .make({
    init: () => null,
    update: {
      ClickedUseSaved: ($) =>
        $.run(DiscardText.make({ id: $.props.id }).pipe(Command.asNoop)),
    },
    view: (h) =>
      h.section
        .class(
          "grid flex-none gap-3 border-line border-t bg-panel px-5.5 py-4 md:px-14"
        )
        .children(
          h.p
            .attr("role", "alert")
            .class("max-w-160 text-notice")
            .children(
              h.props.atWork && h.props.reason === "Full"
                ? text.refusedFullAtWork
                : reasons[h.props.reason]
            ),
          h.div.class("flex flex-wrap gap-2").children(
            CopyButton(h, {
              props: { id: h.props.id, label: text.copyMine, look: "plain" },
            }),
            h.props.atWork && DiscardButton(h, { props: { id: h.props.id } }),
            h.props.reason === "Stale" &&
              h.button
                .attr("type", "button")
                .class("min-h-11 rounded-xl px-4 font-semibold text-fg")
                .on("click", RefusedNoteMessage.ClickedUseSaved())
                .children(text.useSaved)
          )
        ),
  })
  .pipe(Component.provide(DiscardText.layer));
