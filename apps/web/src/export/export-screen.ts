import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { checkbox } from "#checkbox";
import { menuScreen } from "#menu-screen";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { isPending } from "#notes/note-sync";
import { unsentIn } from "#notes/send-unsent";
import { text } from "#text";
import { ExportNotes, ExportOutcome } from "./export-notes.ts";

const ExportMessage = UiSchema.TaggedEnum({
  Answered: { outcome: ExportOutcome },
  ClickedDownload: {},
  ToggledTrash: {},
});

const words = "text-pretty text-[0.9375rem] leading-5.5";

const saidOf = (outcome: typeof ExportOutcome.Type | null) => {
  switch (outcome?._tag) {
    case "Failed":
      return outcome.why;
    case "Nothing":
      return text.exportNothing;
    case "Ready":
      return text.exported(outcome.count);
    default:
      return "";
  }
};

/** Takes every **Note** out of Pingo, in a file that needs no Pingo to read. */
export const ExportScreen = Html.component({
  message: ExportMessage,
  model: Schema.Struct({
    outcome: Schema.NullOr(ExportOutcome),
    trash: Schema.Boolean,
  }),
  name: "ExportScreen",
  /** Where its close button says it leads. */
  props: Schema.Struct({ close: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ outcome: null, trash: false }),
    update: {
      Answered: ($, { outcome }) => $.evolve({ outcome }),
      ClickedDownload: ($) =>
        $.evolve({ outcome: null }).run(
          ExportNotes.make({ trash: $.model.trash }).pipe(
            Command.map((outcome) => ExportMessage.Answered({ outcome }))
          )
        ),
      ToggledTrash: ($) => $.evolve({ outcome: null, trash: (on) => !on }),
    },
    view: (h, { outcome, trash }) => {
      const book = bookOf(h.queries.book);
      const busy = h.isRunning(ExportNotes);
      // What is on its way arrives before the file is made.
      const stuck = book
        ? unsentIn(book).filter(
            (note) => note.state._tag === "Refused" || isPending(book, note)
          ).length
        : 0;
      const missing = outcome?._tag === "Ready" ? outcome.unsent : 0;
      const warning =
        missing > 0
          ? text.exportMissed(missing)
          : stuck > 0 && !busy && text.exportWillMiss(stuck);
      return menuScreen(
        h,
        { close: h.props.close, title: text.exportNotes },
        h.p.class("pt-1", words).children(text.exportHint),
        h.p.class("mt-2.5", words).children(text.exportCare),
        h.div
          .class("mt-2")
          .children(
            checkbox(h, trash, text.exportTrash, ExportMessage.ToggledTrash())
          ),
        h.p
          .attr("role", "status")
          .class("mb-3 text-notice", words)
          .children(warning),
        h.button
          .attr("type", "button")
          .disabled(busy)
          .class(
            "press min-h-12.5 w-full rounded-xl bg-solid px-5 font-semibold text-on disabled:opacity-70 md:w-auto"
          )
          .on("click", ExportMessage.ClickedDownload())
          .children(text.exportNow),
        h.p
          .attr("role", "status")
          .class("mt-3 min-h-5.5 text-fg", words)
          .children(busy ? text.exporting : saidOf(outcome))
      );
    },
  })
  .pipe(Component.provide([ExportNotes.layer, LiveNotes.layer]));
