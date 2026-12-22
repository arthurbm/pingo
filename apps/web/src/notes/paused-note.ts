import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { text } from "#text";
import { destinationOf } from "./destination.ts";
import { LiveNotes } from "./live-notes.ts";
import { Whereabouts } from "./whereabouts.ts";

class GoOn extends Command.Service<GoOn>()("notes/GoOn", {}) {
  static readonly layer = this.toLayer(
    // Gives the text its cursor, so nothing may come before this in the click.
    Effect.map(
      Whereabouts,
      ({ goOn }) =>
        () =>
          Effect.sync(goOn)
    )
  );
}

const events = { AskedPrivateNote: {} };
const PausedMessage = UiSchema.TaggedEnum({ ...events, ClickedGoOn: {} });
const PausedEvents = UiSchema.TaggedEnum(events);

const answer =
  "flex min-h-13 flex-1 items-center justify-center gap-2 rounded-xl px-3 font-semibold text-[0.9375rem]";

/**
 * Someone back at a **Note** that is visible at work may have another thought
 * in mind. Until they choose, the text cannot change.
 */
export const PausedNote = Html.component({
  events: PausedEvents,
  message: PausedMessage,
  model: Schema.Null,
  name: "PausedNote",
  props: Schema.Struct({ id: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: {
      AskedPrivateNote: ($) => $.emit(PausedEvents.AskedPrivateNote()),
      ClickedGoOn: ($) => $.run(GoOn.make()),
    },
    view: (h) => {
      const book = AsyncResult.getOrElse(h.queries.book, () => undefined);
      const { icon, name } = destinationOf(
        book?.collections ?? [],
        book?.notes.get(h.props.id)?.collection ?? null
      );
      return h.section
        .class("flex w-full flex-col gap-2 md:max-w-105")
        .children(
          h.p
            .attr("role", "alert")
            .class(
              "wrap-anywhere mx-1 mt-0.5 text-[0.9375rem] text-fg leading-5.25"
            )
            .children(
              text.goOnIn(name),
              h.span
                .class("block text-sm text-soft leading-5.25")
                .children(text.goOnHint)
            ),
          h.div.class("flex flex-wrap gap-2").children(
            h.button
              .attr("type", "button")
              .class(
                answer,
                "bg-[color-mix(in_srgb,var(--notice)_13%,var(--tools))] text-notice shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--notice)_62%,transparent)]"
              )
              .on("click", PausedMessage.ClickedGoOn())
              .children(Icon(h, icon), text.goOn),
            h.button
              .attr("type", "button")
              .class(
                answer,
                // As strong as going on: this is the choice that shows nothing.
                "bg-control text-fg shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--fg)_62%,transparent)]"
              )
              .on("click", PausedMessage.AskedPrivateNote())
              .children(Icon(h, "lock"), text.privateNote)
          )
        );
    },
  })
  .pipe(Component.provide([GoOn.layer, LiveNotes.layer]));
