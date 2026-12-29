import type { Collection } from "@pingo/domain";
import { Effect, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { collectionFailure } from "#failure";
import { Icon } from "#icons";
import { calm, curveOf, millisOf } from "#motion";
import { sheet } from "#sheet";
import { TakeCursor } from "#take-cursor";
import { text } from "#text";
import { isEscape, WayBack } from "#way-back";
import type { Destination } from "./destination.ts";
import {
  destinationOf,
  destinationsFrom,
  newCollection,
} from "./destination.ts";
import { NoteHold } from "./hold-left.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { CollectionFailure, NoteSync } from "./note-sync.ts";
import { NoteReveal } from "./reveal.ts";
import { visibilityOf, visibilityWords } from "./visibility.ts";
import { Whereabouts } from "./whereabouts.ts";

const PickerMessage = UiSchema.TaggedEnum({
  Chosen: {},
  ClickedChoose: { collection: Schema.NullOr(Schema.String) },
  ClickedNew: {},
  ClickedOpen: {},
  FailedCreate: { reason: CollectionFailure },
  RequestedClose: {},
  SubmittedNew: { name: Schema.String },
});

/** Sends a **Note** to its destination, creating a **Collection** first. */
class Choose extends Command.Service<Choose>()("notes/Choose", {
  args: {
    id: Schema.String,
    to: UiSchema.TaggedEnum({
      Known: { collection: Schema.NullOr(Schema.String) },
      New: { name: Schema.String },
    }),
  },
  success: PickerMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const sync = yield* NoteSync;
      const whereabouts = yield* Whereabouts;
      return ({ id, to }) => {
        const move = (collection: string | null) => {
          whereabouts.wrote();
          sync.edit(id, { collection });
          sync.flush(id);
          return PickerMessage.Chosen();
        };
        if (to._tag === "Known") {
          return Effect.sync(() => move(to.collection));
        }
        const wanted = newCollection(to.name);
        return wanted
          ? sync.createCollection(wanted).pipe(
              Effect.map(move),
              Effect.catch((reason) =>
                Effect.succeed(PickerMessage.FailedCreate({ reason }))
              )
            )
          : Effect.succeed(PickerMessage.FailedCreate({ reason: "Failed" }));
      };
    })
  );
}

/** The icon answers when the server shows the **Note** there. */
const Nudges = Mount.make(
  "DestinationNudges",
  { args: { turn: Schema.Number } },
  (icon: HTMLElement, { turn }, changes) =>
    changes.pipe(
      Stream.filter((next) => next.turn > turn),
      Stream.runForEach(() =>
        Effect.sync(() => {
          if (!calm.matches) {
            icon.animate(
              [
                { transform: "translate(-4px, 4px)" },
                { transform: "translate(2px, -2px)" },
                { transform: "none" },
              ],
              { duration: millisOf("nudge"), easing: curveOf("out") }
            );
          }
        })
      ),
      Effect.as(Component.noop)
    )
);

const optionLook =
  "flex min-h-14 w-full items-center gap-3.5 rounded-xl px-2.5 text-left text-fg hover:bg-tint active:scale-100";

const labels = <M>(
  h: Html.H<M>,
  { name, shared, visibility }: Destination,
  /** Whether there is room for all the words on who sees it. */
  roomy = false
) =>
  h.span.class("min-w-0 flex-1 leading-5").children(
    h.b.class("block truncate font-semibold").children(name),
    h.span
      .class(
        "block text-[0.8125rem] leading-4.5",
        // Large text on a small phone takes a second line, never the words.
        !roomy && "truncate @max-[18rem]:whitespace-normal"
      )
      .class(shared ? "text-notice" : "text-soft")
      .children(visibility)
  );

/**
 * Where a **Note** goes and who sees it there. Opening it leaves the cursor in
 * the text, so closing it gives back the same place.
 */
export const DestinationPicker = Html.component({
  message: PickerMessage,
  model: Schema.Struct({
    failed: Schema.NullOr(CollectionFailure),
    naming: Schema.Boolean,
    open: Schema.Boolean,
  }),
  name: "DestinationPicker",
  props: Schema.Struct({ id: Schema.String }),
  queries: {
    book: { args: () => ({}), query: LiveNotes },
    hold: { args: ({ props }) => ({ id: props.id }), query: NoteHold },
    reveal: { args: ({ props }) => ({ id: props.id }), query: NoteReveal },
  },
})
  .make({
    init: () => ({ failed: null, naming: false, open: false }),
    update: {
      Chosen: ($) => $.evolve({ open: false }),
      ClickedChoose: ($, { collection }) =>
        $.run(
          Choose.make({ id: $.props.id, to: { _tag: "Known", collection } })
        ),
      ClickedNew: ($) => $.evolve({ naming: true }),
      ClickedOpen: ($) => $.set({ failed: null, naming: false, open: true }),
      FailedCreate: ($, { reason }) => $.evolve({ failed: reason }),
      RequestedClose: ($) => $.evolve({ open: false }),
      SubmittedNew: ($, { name }) =>
        $.evolve({ failed: null }).run(
          Choose.make({ id: $.props.id, to: { _tag: "New", name } })
        ),
    },
    view: (h, { failed, naming, open }) => {
      const book = bookOf(h.queries.book);
      const collections: readonly Collection[] = book?.collections ?? [];
      const note = book?.notes.get(h.props.id);
      const chosen = destinationOf(collections, note?.collection ?? null);
      const hold = AsyncResult.getOrElse(h.queries.hold, () => null);
      const reveal = AsyncResult.getOrElse(h.queries.reveal, () => ({
        turn: 0,
        waiting: false,
      }));
      const known = book && note && visibilityOf(book, note, hold);
      // Undo ends a moment before the server shows it.
      const visibility = known === "visible" && reveal.waiting ? "held" : known;
      const atWork = visibility
        ? visibility === "visible" || visibility === "leaving"
        : chosen.shared;
      const here = {
        ...chosen,
        shared: chosen.shared || visibility === "leaving",
        visibility:
          (visibility && visibilityWords[visibility]) ?? chosen.visibility,
      };
      const option = (
        place: Destination,
        button: ReturnType<typeof h.button.key>
      ) =>
        button
          .key(place.id ?? "inbox")
          .attrs({
            "aria-pressed": place.id === here.id ? "true" : "false",
            type: "button",
          })
          .class(optionLook)
          .on("click", PickerMessage.ClickedChoose({ collection: place.id }))
          .children(
            h.span.class(place.color).children(Icon(h, place.icon)),
            labels(h, place, true),
            place.id === here.id &&
              h.span.class("text-accent").children(Icon(h, "check"))
          );
      const creation = h.form
        .on("submit", ({ fields }) =>
          PickerMessage.SubmittedNew({ name: fields.name ?? "" })
        )
        .class("mt-1.5 flex flex-wrap gap-2.5")
        .children(
          h.input
            .attrs({
              "aria-label": text.collectionName,
              autocomplete: "off",
              maxlength: "60",
              name: "name",
              placeholder: text.collectionName,
              required: "",
              type: "text",
            })
            .class(
              "h-12.5 min-w-[min(10rem,100%)] flex-1 rounded-xl border border-line bg-bg px-3.5 text-[1.0625rem] text-fg"
            )
            .onMount(TakeCursor()),
          h.button
            .attr("type", "submit")
            .disabled(h.isRunning(Choose))
            .class(
              "min-h-12.5 flex-auto rounded-xl bg-solid px-4 font-semibold text-on disabled:opacity-70 md:flex-none"
            )
            .children(text.create)
        );
      return h.div.class("min-w-0 flex-1 md:flex-none").children(
        h.button
          .attrs({
            "aria-haspopup": "dialog",
            "aria-label": `${text.destination}: ${here.name}. ${here.visibility}`,
            type: "button",
          })
          .class(
            "flex min-h-12.5 w-full items-center gap-2.75 rounded-xl px-3 text-left text-fg transition-[background-color,box-shadow,scale] duration-swap ease-out @max-[18rem]:px-2.5 @max-[18rem]:py-1 md:min-w-56",
            atWork
              ? "bg-warned shadow-[inset_0_0_0_1.5px_var(--notice)]"
              : "bg-control"
          )
          // Leaves the cursor in the text, which gets it back afterwards.
          .on("pointerdown", () => undefined, { preventDefault: "always" })
          .on("click", PickerMessage.ClickedOpen())
          .children(
            h.span
              .class(here.color)
              .onMount(Nudges({ turn: reveal.turn }))
              .children(Icon(h, here.icon)),
            labels(h, here),
            h.span
              .class("text-soft @max-[18rem]:hidden [&_svg]:size-3.5")
              .children(Icon(h, "down"))
          ),
        Dialog(h, {
          onEmit: {
            RequestedClose: () => PickerMessage.RequestedClose(),
            RequestedOpen: () => undefined,
            Settled: () => undefined,
          },
          props: { finalFocus: false, open },
          view: (dialog) =>
            h.div
              .onMount(WayBack({ open }))
              .on("keydown", (event) =>
                isEscape(event) ? PickerMessage.RequestedClose() : undefined
              )
              .children(
                sheet(h, dialog, text.keepIn, [
                  h.div.class("-mx-2.5 mt-2").children(
                    destinationsFrom(collections).map((place) =>
                      option(
                        place,
                        place.id === here.id
                          ? dialog.initialFocus(h.button)
                          : h.button
                      )
                    ),
                    !naming &&
                      h.button
                        .key("new")
                        .attr("type", "button")
                        .class(optionLook, "font-semibold")
                        .on("click", PickerMessage.ClickedNew())
                        .children(
                          h.span.class("text-soft").children(Icon(h, "plus")),
                          text.newCollection
                        )
                  ),
                  naming && creation,
                  atWork &&
                    h.p
                      .class("mt-3 text-[0.9375rem] text-soft leading-5.5")
                      .children(text.copiedStays),
                  failed !== null &&
                    h.p
                      .attr("role", "alert")
                      .class("mt-3 text-[0.9375rem] text-notice leading-5.5")
                      .children(collectionFailure(failed)),
                ])
              ),
        })
      );
    },
  })
  .pipe(
    Component.provide([
      Choose.layer,
      LiveNotes.layer,
      NoteHold.layer,
      NoteReveal.layer,
    ])
  );
