import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { text } from "#text";
import { CopyButton } from "./copy-button.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { NoteSync } from "./note-sync.ts";

const RetryMessage = UiSchema.TaggedEnum({ Clicked: {} });

class Retry extends Command.Service<Retry>()("notes/Retry", {}) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => () => Effect.sync(sync.retry))
  );
}

/** Tries again to keep, connect and send. */
export const RetryButton = Html.component({
  message: RetryMessage,
  model: Schema.Null,
  name: "RetryButton",
})
  .make({
    init: () => null,
    update: { Clicked: ($) => $.run(Retry.make()) },
    view: (h) =>
      h.button
        .attr("type", "button")
        .class("min-h-11 rounded-xl bg-control px-4 font-semibold text-fg")
        .on("click", RetryMessage.Clicked())
        .children(text.tryAgain),
  })
  .pipe(Component.provide(Retry.layer));

/** Says that the device did not keep the text, which is still in the editor. */
export const DeviceNotice = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "DeviceNotice",
  props: Schema.Struct({ id: Schema.String }),
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.section
      .class(
        "grid min-h-0 shrink gap-3 overflow-y-auto border-line border-t bg-panel px-5.5 py-4 md:px-14"
      )
      .children(
        h.p
          .attr("role", "alert")
          .class("max-w-160 text-notice")
          .children(text.deviceFailed),
        h.div.class("flex flex-wrap gap-2").children(
          CopyButton(h, {
            props: {
              id: h.props.id,
              label: text.copyMine,
              look: "plain",
              writing: true,
            },
          }),
          RetryButton(h, {})
        )
      ),
});

/**
 * Says where the text of a **Note** is while the server is out of reach. A work
 * browser keeps nothing, so there it also offers to copy it.
 */
export const OfflineNotice = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "OfflineNotice",
  props: Schema.Struct({ id: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => {
      const device = bookOf(h.queries.book)?.device;
      return h.section
        .class(
          "flex flex-none flex-wrap items-center gap-x-3 gap-y-2 border-line border-t bg-panel py-2 pr-3.5 pl-5.5 text-[0.9375rem] leading-5.5 transition-opacity duration-swap ease-out starting:opacity-0 md:pr-4 md:pl-14"
        )
        .children(
          h.p
            .class("min-w-40 flex-1 text-pretty text-soft")
            .children(device === "kept" ? text.keptHere : text.onlyHere),
          device === "unused" &&
            CopyButton(h, {
              props: {
                id: h.props.id,
                label: text.copyMine,
                look: "plain",
                writing: true,
              },
            }),
          RetryButton(h, {})
        );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
