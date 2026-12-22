import { Schema } from "effect";
import type { View } from "effect/ui";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { Icon } from "#icons";
import type { Destination } from "#notes/destination";
import { destinationOf, destinationsFrom } from "#notes/destination";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { AppRoute } from "#routes";
import { sheet } from "#sheet";
import { text } from "#text";
import { whenDrawn } from "#when-drawn";
import { Focus, FocusOn, focusing } from "./focus.ts";

/** With more places than this, the last button opens a list of all. */
const MOST = 7;

/** What the list on screen is about. */
const Choosing = Schema.Literals(["labels", "places"]);

const FilterMessage = UiSchema.TaggedEnum({
  Chose: { focus: FocusOn },
  ClickedMore: { choosing: Choosing },
  ClosedMore: {},
});

const nameOf = (place: string | null) => place ?? "inbox";
/** What tells its button from the others. */
const keyOf = (focus: NonNullable<FocusOn>) =>
  "label" in focus ? `label-${focus.label}` : nameOf(focus.collection);

/** The button that was pressed may be gone. This one took its place. */
const FocusPlace = Command.make(
  "FocusPlace",
  { args: { place: Schema.String }, mode: "switch" },
  ({ place }) =>
    whenDrawn("[data-filter]", (bar) =>
      (
        bar.querySelector<HTMLElement>(`[data-place="${CSS.escape(place)}"]`) ??
        bar
      ).focus({ preventScroll: true })
    )
);

const buttonLook =
  "flex min-h-11 flex-none items-center gap-2 rounded-full text-[0.9375rem] transition-[background-color,border-color,opacity] duration-swap ease-out hover:bg-tint starting:opacity-0 md:min-h-8.5";
const placeLook =
  "max-w-56 border border-line px-3.5 text-text md:px-3 [&_svg]:size-4.5";

/**
 * Limits the grid or the list to one **Collection**, the **Inbox** or one
 * **Label**. While it does, only that one is left here, beside the way back to
 * everything. It shows nothing in a browser with a single place to look at and
 * no **Labels**.
 *
 * It needs no props, so a screen adds it with one line.
 */
export const FilterBar = Html.component({
  message: FilterMessage,
  model: Schema.Struct({
    /** It stays while the sheet closes. */
    choosing: Choosing,
    open: Schema.Boolean,
  }),
  name: "FilterBar",
  queries: { book: { args: () => ({}), query: LiveNotes } },
  reads: { focus: Focus },
})
  .make({
    init: () => ({ choosing: "places", open: false }),
    update: {
      Chose: ($, { focus }) => {
        const place = focus ?? $.reads.focus;
        const next = $.evolve({ open: false }).send(
          Focus,
          focusing.Chose({ focus })
        );
        return place
          ? next.run(
              FocusPlace.make({ place: keyOf(place) }).pipe(Command.asNoop)
            )
          : next;
      },
      ClickedMore: ($, { choosing }) => $.set({ choosing, open: true }),
      ClosedMore: ($) => $.evolve({ open: false }),
    },
    view: (h, { choosing, open }) => {
      const book = bookOf(h.queries.book);
      const { focus } = h.reads;
      const places = destinationsFrom(book?.collections ?? []).filter(
        (known) => book?.inbox || known.id !== null
      );
      const { labels = [] } = book ?? {};
      if (
        !book ||
        (places.length < 2 && labels.length === 0 && focus === null)
      ) {
        return h.div.attr("hidden", "");
      }
      const place = (
        { color, icon, id, name }: Destination,
        pressed: boolean
      ) =>
        h.button
          .key(nameOf(id))
          .attrs({
            "aria-pressed": pressed ? "true" : "false",
            "data-place": nameOf(id),
            type: "button",
          })
          .class(
            buttonLook,
            placeLook,
            pressed && "border-accent bg-marked font-semibold text-fg"
          )
          .on(
            "click",
            FilterMessage.Chose({ focus: pressed ? null : { collection: id } })
          )
          .children(
            h.span.class(color).children(Icon(h, icon)),
            h.span.class("truncate").children(name)
          );
      const chosenLabel = (name: string) =>
        h.button
          .key(`label-${name}`)
          .attrs({
            "aria-pressed": "true",
            "data-place": `label-${name}`,
            type: "button",
          })
          .class(
            buttonLook,
            placeLook,
            "border-accent bg-marked font-semibold text-fg"
          )
          .on("click", FilterMessage.Chose({ focus: null }))
          .children(Icon(h, "label"), h.span.class("truncate").children(name));
      const opener = (
        what: typeof Choosing.Type,
        ...content: readonly View.Input<typeof FilterMessage.Type>[]
      ) =>
        h.button
          .key(`more-${what}`)
          .attrs({ "aria-haspopup": "dialog", type: "button" })
          .class(buttonLook, placeLook)
          .on("click", FilterMessage.ClickedMore({ choosing: what }))
          .children(
            ...content,
            h.span.class("text-soft [&_svg]:size-3.5").children(Icon(h, "down"))
          );
      const option = (
        focusOn: NonNullable<FocusOn>,
        name: string,
        icon: View.Input<typeof FilterMessage.Type>,
        button: ReturnType<typeof h.button.key>
      ) =>
        button
          .key(keyOf(focusOn))
          .attr("type", "button")
          .class(
            "flex min-h-12 w-full items-center gap-3.5 rounded-xl px-2.5 text-left font-semibold text-fg hover:bg-tint active:scale-100"
          )
          .on("click", FilterMessage.Chose({ focus: focusOn }))
          .children(
            icon,
            h.span.class("min-w-0 flex-1 truncate").children(name)
          );
      // One place alone is everything there is.
      const alone = places.length < 2;
      const first = places.length > MOST ? places.slice(0, MOST - 1) : places;
      const few = alone ? [] : first;
      return h.div
        .attrs({
          "aria-label": text.showOnly,
          "data-filter": "",
          role: "group",
          tabindex: "-1",
        })
        .class(
          "flex min-w-0 items-center gap-2 overflow-x-auto outline-none [scrollbar-width:none] max-md:px-5.5 max-md:pb-1.5"
        )
        .children(
          focus && [
            "label" in focus
              ? chosenLabel(focus.label)
              : place(destinationOf(book.collections, focus.collection), true),
            h.button
              .key("everything")
              .attr("type", "button")
              .class(
                buttonLook,
                "px-3 font-semibold text-accent [&_svg]:size-4"
              )
              .on("click", FilterMessage.Chose({ focus: null }))
              .children(Icon(h, "close"), text.showEverything),
          ],
          // First, or many places would push it out of a phone.
          !focus &&
            labels.length > 0 &&
            opener(
              "labels",
              Icon(h, "label"),
              h.span.class("max-md:sr-only").children(text.labels)
            ),
          !focus && few.map((each) => place(each, false)),
          !(focus || alone) &&
            places.length > few.length &&
            opener("places", text.more),
          Dialog(h, {
            onEmit: {
              RequestedClose: () => FilterMessage.ClosedMore(),
              RequestedOpen: () => undefined,
              Settled: () => undefined,
            },
            props: { open },
            view: (dialog) =>
              h.div(
                sheet(h, dialog, text.showOnly, [
                  h.div
                    .class("-mx-2.5 mt-2")
                    .children(
                      choosing === "labels"
                        ? labels.map((label, index) =>
                            option(
                              { label },
                              label,
                              h.span
                                .class("text-soft")
                                .children(Icon(h, "label")),
                              index === 0
                                ? dialog.initialFocus(h.button)
                                : h.button
                            )
                          )
                        : places.map(({ color, icon, id, name }, index) =>
                            option(
                              { collection: id },
                              name,
                              h.span.class(color).children(Icon(h, icon)),
                              index === 0
                                ? dialog.initialFocus(h.button)
                                : h.button
                            )
                          )
                    ),
                  book.inbox &&
                    h.a
                      .attr(
                        "href",
                        choosing === "labels"
                          ? AppRoute.Labels.href()
                          : AppRoute.Collections.href()
                      )
                      .class(
                        "press mt-3 flex min-h-12.5 items-center justify-center rounded-xl bg-control px-4 font-semibold text-fg"
                      )
                      .on("click", FilterMessage.ClosedMore())
                      .children(
                        choosing === "labels"
                          ? text.manageLabels
                          : text.manageCollections
                      ),
                ])
              ),
          })
        );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
