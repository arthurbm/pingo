import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { askFirst } from "#ask-first";
import { Icon } from "#icons";
import { menuScreen } from "#menu-screen";
import { absence } from "#notes/absence";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { LabelForm, labelProblem } from "./label-form.ts";
import { LabelOutcome } from "./label-outcome.ts";
import { RemoveLabel } from "./remove-label.ts";

const ScreenMessage = UiSchema.TaggedEnum({
  AskedRemove: { name: Schema.String },
  Cancelled: {},
  ClickedEdit: { name: Schema.String },
  ClosedForm: {},
  Confirmed: {},
  Removed: { outcome: LabelOutcome },
});

const Hint = Html.ref("LabelsHint", "p");

/** Every **Label**, to rename or delete it. New ones start on a **Note**. */
export const LabelsScreen = Html.component({
  message: ScreenMessage,
  model: Schema.Struct({
    editing: Schema.NullOr(Schema.String),
    problem: Schema.NullOr(Schema.String),
    /** What is asked about. It stays while the sheet closes. */
    removing: Schema.NullOr(
      Schema.Struct({ name: Schema.String, open: Schema.Boolean })
    ),
  }),
  name: "LabelsScreen",
  /** Where its close button says it leads. */
  props: Schema.Struct({ close: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ editing: null, problem: null, removing: null }),
    update: {
      AskedRemove: ($, { name }) =>
        $.set({ editing: null, problem: null, removing: { name, open: true } }),
      Cancelled: ($) =>
        $.evolve({ removing: (asked) => asked && { ...asked, open: false } }),
      ClickedEdit: ($, { name }) => $.evolve({ editing: name }),
      ClosedForm: ($) => $.evolve({ editing: null }),
      Confirmed: ($) =>
        $.model.removing
          ? $.evolve({ problem: null }).run(
              RemoveLabel.make({ name: $.model.removing.name }).pipe(
                Command.map((outcome) => ScreenMessage.Removed({ outcome }))
              )
            )
          : $.model,
      Removed: ($, { outcome }) =>
        outcome === "Done"
          ? $.evolve({
              removing: (asked) => asked && { ...asked, open: false },
            })
              .send(
                Toast,
                toast.Said({ mood: "serious", words: text.labelDeleted })
              )
              // What had the cursor before is not there any more.
              .run(HtmlCommand.Focus.make({ ref: Hint }).pipe(Command.asNoop))
          : $.evolve({ problem: labelProblem[outcome] }),
    },
    view: (h, { editing, problem, removing }) => {
      const book = bookOf(h.queries.book);
      const labels = book?.labels ?? [];
      const missing = absence(book, text.signedOut);
      return h.div.class("contents").children(
        menuScreen(
          h,
          { close: h.props.close, title: text.labels },
          missing !== undefined &&
            h.p
              .attr("role", "status")
              .class("text-pretty py-3 text-soft")
              .children(missing),
          h.p
            .ref(Hint)
            .attr("tabindex", "-1")
            .class("text-pretty pb-3 text-soft leading-5.5 outline-none")
            .children(text.labelsHint),
          missing === undefined &&
            labels.length === 0 &&
            h.div
              .class("py-3")
              .children(
                h.p.class("font-semibold text-fg").children(text.labelsEmpty),
                h.p
                  .class("text-pretty text-soft")
                  .children(text.labelsEmptyHint)
              ),
          labels.length > 0 &&
            h.ul(
              labels.map((name) =>
                h.li
                  .key(name)
                  .class("border-line border-t py-1 first:border-t-0")
                  .children(
                    h.button
                      .attrs({
                        "aria-label": text.editOf(name),
                        type: "button",
                      })
                      .class(
                        "-mx-2.5 flex min-h-12 w-[calc(100%+1.25rem)] items-center gap-3.5 rounded-xl px-2.5 text-left hover:bg-tint active:scale-100"
                      )
                      .on("click", ScreenMessage.ClickedEdit({ name }))
                      .children(
                        h.span.class("text-soft").children(Icon(h, "label")),
                        h.span
                          .class(
                            "wrap-anywhere line-clamp-2 min-w-0 flex-1 font-medium text-fg"
                          )
                          .children(name),
                        h.span
                          .class("text-soft [&_svg]:size-4")
                          .children(Icon(h, "pen"))
                      )
                  )
              )
            )
        ),
        editing !== null &&
          LabelForm(h, {
            key: editing,
            onEmit: {
              AskedRemove: ({ name }) => ScreenMessage.AskedRemove({ name }),
              Closed: () => ScreenMessage.ClosedForm(),
            },
            props: { name: editing },
          }),
        askFirst(h, {
          action: text.delete,
          busy: h.isRunning(RemoveLabel),
          cancelled: ScreenMessage.Cancelled(),
          confirmed: ScreenMessage.Confirmed(),
          open: removing?.open === true,
          problem,
          question: removing && {
            details: text.deleteLabelHint,
            title: text.deleteLabelTitle(removing.name),
          },
        })
      );
    },
  })
  .pipe(Component.provide([LiveNotes.layer, RemoveLabel.layer]));
