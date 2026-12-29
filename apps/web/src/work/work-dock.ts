import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { Icon } from "#icons";
import { LabelsButton } from "#labels/labels-button";
import { CopyWritten } from "#notes/copy-button";
import type { Destination } from "#notes/destination";
import { destinationOf } from "#notes/destination";
import { NewNoteBy } from "#notes/keeping";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { NewNoteButton } from "#notes/new-note-button";
import { NoteSync } from "#notes/note-sync";
import { UndoMove } from "#notes/undo-move";
import { sheet } from "#sheet";
import { text } from "#text";
import { isEscape, WayBack } from "#way-back";
import { DiscardButton } from "./discard-button.ts";
import { isUndecided } from "./unsent.ts";

/** As many as show side by side. More of them open in a sheet. */
const AT_HAND = 6;

const WorkDockMessage = UiSchema.TaggedEnum({
  AskedNewNote: { by: NewNoteBy },
  Chosen: {},
  ClickedChoose: { collection: Schema.String },
  ClickedOpen: {},
  RequestedClose: {},
});
const WorkDockEvents = UiSchema.TaggedEnum({
  AskedNewNote: { by: NewNoteBy },
});

/** Puts a **Note** in one of the **Collections** of this browser. */
class ChooseAtWork extends Command.Service<ChooseAtWork>()(
  "work/ChooseAtWork",
  { args: { collection: Schema.String, id: Schema.String } }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ collection, id }) =>
          Effect.sync(() => {
            sync.edit(id, { collection });
            sync.flush(id);
            // The button that was pressed goes away. The text is what is next.
            document
              .querySelector<HTMLTextAreaElement>("textarea[name=body]")
              ?.focus({ preventScroll: true });
          })
    )
  );
}

/**
 * Under the text of a **Note** at work: in which **Collection** it is. A new one
 * has to be given one of several, and only says so, because writing comes first.
 */
export const WorkDock = Html.component({
  events: WorkDockEvents,
  message: WorkDockMessage,
  model: Schema.Struct({ open: Schema.Boolean }),
  name: "WorkDock",
  props: Schema.Struct({
    id: Schema.String,
    /** Whether the next **Note** waits for this one. */
    waits: Schema.Boolean,
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ open: false }),
    update: {
      AskedNewNote: ($, { by }) => $.emit(WorkDockEvents.AskedNewNote({ by })),
      Chosen: ($) => $.evolve({ open: false }),
      ClickedChoose: ($, { collection }) =>
        $.run(
          ChooseAtWork.make({ collection, id: $.props.id }).pipe(
            Command.map(() => WorkDockMessage.Chosen())
          )
        ),
      ClickedOpen: ($) => $.evolve({ open: true }),
      RequestedClose: ($) => $.evolve({ open: false }),
    },
    view: (h, { open }) => {
      const { id, waits } = h.props;
      const book = bookOf(h.queries.book);
      const note = book?.notes.get(id);
      const places = (book?.collections ?? []).map((collection) =>
        destinationOf([collection], collection.id)
      );
      const chosen = places.find((place) => place.id === note?.collection);
      const asks = note !== undefined && isUndecided(note);
      const pick = (place: Destination) =>
        WorkDockMessage.ClickedChoose({ collection: place.id ?? "" });

      const chip = (place: Destination) =>
        h.button
          .key(place.id ?? "")
          .attr("type", "button")
          .class(
            "press flex min-h-11 max-w-full items-center gap-2.25 rounded-xl bg-control px-3.5 font-semibold text-fg"
          )
          // Leaves the cursor in the text, which gets it back afterwards.
          .on("pointerdown", () => undefined, { preventDefault: "always" })
          .on("click", pick(place))
          .children(
            h.span.class(place.color).children(Icon(h, place.icon)),
            h.span.class("truncate").children(place.name)
          );
      // Large text on a small phone leaves room for the name beside **+**, and
      // the bar at the top says who sees it.
      const label = (place: Destination | undefined) => [
        h.span
          .class(place?.color ?? "text-soft", "@max-[18rem]:hidden")
          .children(Icon(h, place?.icon ?? "inbox")),
        h.span
          .class("min-w-0 flex-1 leading-5")
          .children(
            h.b
              .class(
                "block truncate font-semibold @max-[18rem]:wrap-anywhere @max-[18rem]:line-clamp-2 @max-[18rem]:whitespace-normal"
              )
              .children(place?.name ?? text.chooseWhere),
            place &&
              h.span
                .class(
                  "block truncate text-[0.8125rem] text-soft leading-4.5 @max-[18rem]:sr-only"
                )
                .children(text.seenAtWork)
          ),
      ];
      const box =
        "flex min-h-12.5 items-center gap-2.75 rounded-xl px-3 @max-[18rem]:px-1.5";
      const destination = () => {
        if (places.length <= 1) {
          // Nothing to choose, so nothing to press.
          return (
            chosen &&
            h.div
              .class(box, "-ml-3 @max-[18rem]:-ml-1.5")
              .children(label(chosen))
          );
        }
        if (!chosen && places.length <= AT_HAND) {
          return h.div
            .attrs({ "aria-label": text.chooseWhere, role: "group" })
            .class("flex flex-wrap items-center gap-2")
            .children(
              h.span
                .class(
                  "mr-1 text-[0.9375rem]",
                  asks ? "font-semibold text-notice" : "text-soft"
                )
                .children(text.chooseWhere),
              places.map(chip)
            );
        }
        return h.button
          .attrs({
            "aria-haspopup": "dialog",
            "aria-label": chosen
              ? `${text.destination}: ${chosen.name}. ${text.seenAtWork}`
              : text.chooseWhere,
            type: "button",
          })
          .class(
            box,
            "w-full bg-control text-left text-fg md:w-auto md:min-w-56",
            asks && "shadow-[inset_0_0_0_1.5px_var(--notice)]"
          )
          .on("pointerdown", () => undefined, { preventDefault: "always" })
          .on("click", WorkDockMessage.ClickedOpen())
          .children(
            label(chosen),
            h.span
              .class("text-soft @max-[18rem]:hidden [&_svg]:size-3.5")
              .children(Icon(h, "down"))
          );
      };

      return h.div
        .class(
          "flex flex-none flex-wrap items-center gap-2.5 border-line border-t bg-tools px-3.5 pt-2.25 pb-[calc(0.625rem+env(safe-area-inset-bottom))] md:border-t-0 md:bg-transparent md:px-14 md:pt-1 md:pb-6"
        )
        .children(
          h.p
            .attr("role", "status")
            .class("w-full text-[0.9375rem] text-notice empty:hidden")
            .children(
              waits &&
                h.span
                  // Most answers come before anyone could read this.
                  .class(
                    "block py-1 transition-opacity delay-700 duration-swap ease-out starting:opacity-0"
                  )
                  .children(text.nextNoteWaits)
            ),
          UndoMove(h, { props: { id } }),
          h.div
            .class(
              "min-w-0 md:max-w-full",
              // The names to choose from take a row of their own.
              !chosen && places.length > 1 && places.length <= AT_HAND
                ? "w-full"
                : "flex-1 md:flex-none"
            )
            .children(destination()),
          LabelsButton(h, { props: { id, look: "dock" } }),
          CopyWritten(h, { props: { id, look: "dock" } }),
          asks && DiscardButton(h, { props: { id } }),
          h.div
            .class("flex-none md:hidden")
            .children(
              NewNoteButton(
                h,
                WorkDockMessage.AskedNewNote({ by: "tap" }),
                "bar"
              )
            ),
          Dialog(h, {
            onEmit: {
              RequestedClose: () => WorkDockMessage.RequestedClose(),
              RequestedOpen: () => undefined,
              Settled: () => undefined,
            },
            props: { finalFocus: false, open },
            view: (dialog) =>
              h.div
                .onMount(WayBack({ open }))
                .on("keydown", (event) =>
                  isEscape(event) ? WorkDockMessage.RequestedClose() : undefined
                )
                .children(
                  sheet(h, dialog, text.keepIn, [
                    h.div.class("-mx-2.5 mt-2").children(
                      places.map((place, index) =>
                        (place === (chosen ?? places[0])
                          ? dialog.initialFocus(h.button)
                          : h.button
                        )
                          .key(place.id ?? `${index}`)
                          .attrs({
                            "aria-pressed": place === chosen ? "true" : "false",
                            type: "button",
                          })
                          .class(
                            "flex min-h-14 w-full items-center gap-3.5 rounded-xl px-2.5 text-left font-semibold text-fg hover:bg-tint"
                          )
                          .on("click", pick(place))
                          .children(
                            h.span
                              .class(place.color)
                              .children(Icon(h, place.icon)),
                            h.span
                              .class("min-w-0 flex-1 truncate")
                              .children(place.name),
                            place === chosen &&
                              h.span
                                .class("text-accent")
                                .children(Icon(h, "check"))
                          )
                      )
                    ),
                  ])
                ),
          })
        );
    },
  })
  .pipe(Component.provide([ChooseAtWork.layer, LiveNotes.layer]));
