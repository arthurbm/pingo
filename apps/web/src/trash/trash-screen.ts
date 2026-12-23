import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { askFirst } from "#ask-first";
import { Icon } from "#icons";
import { menuScreen } from "#menu-screen";
import { absence } from "#notes/absence";
import { bookOf, LiveNotes } from "#notes/live-notes";
import type { LocalNote } from "#notes/note-record";
import { NoteSync } from "#notes/note-sync";
import { preview } from "#notes/preview";
import { AppRoute } from "#routes";
import { erasureOf, text } from "#text";
import { Toast, toast } from "#toast";
import { RestoreButton } from "./restore-button.ts";

const Outcome = Schema.Literals(["erased", "failed"]);

class Erase extends Command.Service<Erase>()("trash/Erase", {
  args: { ids: Schema.Array(Schema.String) },
  success: Outcome,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ ids }) =>
          Effect.match(sync.erase(ids), {
            onFailure: () => "failed" as const,
            onSuccess: () => "erased" as const,
          })
    )
  );
}

/** What the person asked to erase, as they saw it. */
const Erasing = Schema.Struct({
  ids: Schema.Array(Schema.String),
  /** Of the only one. `null` for all of them. */
  name: Schema.NullOr(Schema.String),
});

const TrashMessage = UiSchema.TaggedEnum({
  Answered: { outcome: Outcome },
  AskedErase: { erasing: Erasing },
  Cancelled: {},
  Confirmed: {},
});

/** The last one thrown away first. That one is what people look for. */
const newestFirst = (notes: Iterable<LocalNote>) =>
  Array.from(notes).sort(
    (a, b) =>
      (b.eraseAt ?? Number.POSITIVE_INFINITY) -
        (a.eraseAt ?? Number.POSITIVE_INFINITY) || a.id.localeCompare(b.id)
  );

const row = <M>(
  h: Html.H<M>,
  note: LocalNote,
  asked: (erasing: typeof Erasing.Type) => M,
  /** On its way out for good. It comes back if that fails. */
  leaves: boolean
) => {
  const title = note.title.trim();
  const start = preview(note.body);
  const name = title || start || text.emptyNote;
  return h.li
    .key(note.id)
    .class(
      "flex flex-wrap items-center gap-x-2.5 gap-y-2 border-line border-t py-3 transition-opacity duration-swap ease-out first:border-t-0",
      leaves && "opacity-0"
    )
    .children(
      h.a
        .attr("href", AppRoute.ReadNote.href({ params: { id: note.id } }))
        .class("min-w-[min(10rem,100%)] flex-1 rounded-lg")
        .children(
          h.span
            .class("wrap-anywhere line-clamp-2 font-medium text-fg leading-5.5")
            .children(name),
          h.span
            .class("block text-sm text-soft leading-5")
            .children(erasureOf(note.eraseAt))
        ),
      h.div.class("-mr-2 flex flex-none items-center gap-0.5").children(
        RestoreButton(h, {
          key: note.id,
          props: {
            id: note.id,
            label: text.restoreOf(name.slice(0, 80)),
            look: "plain",
          },
        }),
        h.button
          .attrs({
            "aria-label": text.eraseOf(name.slice(0, 80)),
            title: text.erase,
            type: "button",
          })
          .class(
            "grid size-11 place-items-center rounded-xl text-soft hover:bg-tint hover:text-fg"
          )
          .on("click", asked({ ids: [note.id], name }))
          .children(Icon(h, "trash"))
      )
    );
};

/** Deleted **Notes**, when each is erased, and the way back. */
export const TrashScreen = Html.component({
  message: TrashMessage,
  model: Schema.Struct({
    /** It stays while the sheet closes. */
    erasing: Schema.NullOr(Erasing),
    failed: Schema.Boolean,
    open: Schema.Boolean,
  }),
  name: "TrashScreen",
  /** Where its close button says it leads. */
  props: Schema.Struct({ close: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ erasing: null, failed: false, open: false }),
    update: {
      Answered: ($, { outcome }) =>
        outcome === "failed"
          ? $.evolve({ failed: true })
          : $.evolve({ open: false }).send(
              Toast,
              toast.Said({
                mood: "serious",
                words: text.erasedForGood($.model.erasing?.ids.length ?? 1),
              })
            ),
      AskedErase: (_, { erasing }) => ({ erasing, failed: false, open: true }),
      Cancelled: ($) => $.evolve({ open: false }),
      Confirmed: ($) =>
        $.model.erasing
          ? $.evolve({ failed: false }).run(
              Erase.make({ ids: $.model.erasing.ids }).pipe(
                Command.map((outcome) => TrashMessage.Answered({ outcome }))
              )
            )
          : $.model,
    },
    view: (h, { erasing, failed, open }) => {
      const book = bookOf(h.queries.book);
      const notes = newestFirst(book?.trash.values() ?? []);
      const asked = (what: typeof Erasing.Type) =>
        TrashMessage.AskedErase({ erasing: what });
      const missing = absence(book, text.signedOut);
      return h.div.class("contents").children(
        menuScreen(
          h,
          { close: h.props.close, title: text.trash },
          missing !== undefined &&
            h.p
              .attr("role", "status")
              .class("text-pretty py-3 text-soft")
              .children(missing),
          missing === undefined &&
            notes.length === 0 &&
            h.div
              .class("py-3")
              .children(
                h.p.class("font-semibold text-fg").children(text.trashEmpty),
                h.p.class("text-pretty text-soft").children(text.trashEmptyHint)
              ),
          notes.length > 0 &&
            h.div
              .class(
                "flex flex-wrap items-center gap-x-4 gap-y-2.5 border-line border-b pb-3.5"
              )
              .children(
                h.p
                  .class(
                    "min-w-[min(13rem,100%)] flex-1 text-pretty text-soft leading-5.5"
                  )
                  .children(text.trashHint),
                h.button
                  .attr("type", "button")
                  .class(
                    "min-h-11 max-w-full flex-none rounded-xl bg-control px-4 font-semibold text-[0.9375rem] text-fg"
                  )
                  .on(
                    "click",
                    asked({ ids: notes.map(({ id }) => id), name: null })
                  )
                  .children(text.emptyTrash)
              ),
          notes.length > 0 &&
            h.ul(
              notes.map((note) =>
                h.lazy(
                  row,
                  note,
                  asked,
                  h.isRunning(Erase) && erasing?.ids.includes(note.id) === true
                )
              )
            )
        ),
        askFirst(h, {
          action: text.erase,
          busy: h.isRunning(Erase),
          cancelled: TrashMessage.Cancelled(),
          confirmed: TrashMessage.Confirmed(),
          open,
          problem: failed ? text.failed : null,
          question: erasing && {
            details: [
              erasing.name !== null &&
                h.span
                  .class("wrap-anywhere mb-1.5 line-clamp-2 text-fg")
                  .children(erasing.name),
              text.eraseHint,
            ],
            title:
              erasing.name === null
                ? text.eraseManyTitle(erasing.ids.length)
                : text.eraseTitle,
          },
        })
      );
    },
  })
  .pipe(Component.provide([Erase.layer, LiveNotes.layer]));
