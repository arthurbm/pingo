import { bytesOf, MAX_BODY_BYTES, MAX_TITLE_CHARACTERS } from "@pingo/domain";
import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { text } from "#text";
import { DiscardButton } from "#work/discard-button";
import { CopyButton } from "./copy-button.ts";
import { DiscardText } from "./discard-text.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { Refusal } from "./note-record.ts";
import type { NoteBook } from "./note-sync.ts";
import type { SaveStatus } from "./save-status.ts";

const RefusedNoteMessage = UiSchema.TaggedEnum({ ClickedUseSaved: {} });

const reasons: Record<Exclude<Refusal, "TooLong">, string> = {
  Full: text.refusedFull,
  NotFound: text.refusedNotFound,
  Paused: text.refusedPaused,
  Stale: text.refusedStale,
};

const kilobytes = (bytes: number) => Math.ceil(bytes / 1000);

/** By how much it is over a limit, what to do, and where it is until then. */
const whyTooLong = (book: NoteBook, id: string) => {
  const { body = "", title = "" } = book.notes.get(id) ?? {};
  const bytes = bytesOf(body);
  return [
    bytes > MAX_BODY_BYTES
      ? text.refusedLongText(kilobytes(bytes), kilobytes(MAX_BODY_BYTES))
      : text.refusedLongTitle(title.length, MAX_TITLE_CHARACTERS),
    book.device === "kept" ? text.keptHere : text.onlyHere,
  ].join(" ");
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
    /** Whether it is under an editor. */
    writing: Schema.Boolean,
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: {
      ClickedUseSaved: ($) =>
        $.run(DiscardText.make({ id: $.props.id }).pipe(Command.asNoop)),
    },
    view: (h) => {
      const { atWork, id, reason, writing } = h.props;
      const why = () => {
        if (reason === "TooLong") {
          const book = bookOf(h.queries.book);
          return book && whyTooLong(book, id);
        }
        return atWork && reason === "Full"
          ? text.refusedFullAtWork
          : reasons[reason];
      };
      return h.section
        .class(
          "grid flex-none gap-3 border-line border-t bg-panel px-5.5 py-4 md:px-14"
        )
        .children(
          h.p
            .attr("role", "alert")
            .class("max-w-160 text-notice")
            .children(why()),
          h.div.class("flex flex-wrap gap-2").children(
            CopyButton(h, {
              props: { id, label: text.copyMine, look: "plain", writing },
            }),
            atWork && DiscardButton(h, { props: { id } }),
            reason === "Stale" &&
              h.button
                .attr("type", "button")
                .class("min-h-11 rounded-xl px-4 font-semibold text-fg")
                .on("click", RefusedNoteMessage.ClickedUseSaved())
                .children(text.useSaved)
          )
        );
    },
  })
  .pipe(Component.provide([DiscardText.layer, LiveNotes.layer]));
