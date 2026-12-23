import { labelFrom } from "@pingo/domain";
import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { Icon } from "#icons";
import { sheet, sheetAnswer } from "#sheet";
import { text, waitOf } from "#text";
import { Toast, toast } from "#toast";
import { LabelOutcome } from "./label-outcome.ts";
import { RenameLabel } from "./rename-label.ts";

const FormMessage = UiSchema.TaggedEnum({
  Answered: { outcome: LabelOutcome },
  AskedRemove: {},
  /** The sheet is gone. */
  Closed: {},
  RequestedClose: {},
  Submitted: { name: Schema.String },
});
const FormEvents = UiSchema.TaggedEnum({
  AskedRemove: { name: Schema.String },
  Closed: {},
});

/** Why the last try did not work, in words. */
export const labelProblem = (
  why: Exclude<typeof LabelOutcome.Type, "Done">
): string => {
  if (typeof why === "number") {
    return text.tooMany(waitOf(why));
  }
  return {
    Failed: text.failed,
    Gone: text.labelGone,
    Taken: text.labelTaken,
  }[why];
};

/**
 * Another name for a **Label**, or the way to delete it. Mounting it opens the
 * sheet, and `Closed` says that it may go.
 */
export const LabelForm = Html.component({
  events: FormEvents,
  message: FormMessage,
  model: Schema.Struct({
    open: Schema.Boolean,
    problem: Schema.NullOr(Schema.String),
    /** What the person asked for on the way out. */
    removing: Schema.Boolean,
  }),
  name: "LabelForm",
  /** As it was when the form opened. */
  props: Schema.Struct({ name: Schema.String }),
})
  .make({
    init: () => ({ open: true, problem: null, removing: false }),
    update: {
      Answered: ($, { outcome }) =>
        outcome === "Done"
          ? $.evolve({ open: false }).send(
              Toast,
              toast.Said({ mood: "glad", words: text.labelRenamed })
            )
          : $.evolve({ problem: labelProblem(outcome) }),
      AskedRemove: ($) => $.evolve({ open: false, removing: true }),
      Closed: ($) =>
        $.emit(
          $.model.removing
            ? FormEvents.AskedRemove({ name: $.props.name })
            : FormEvents.Closed()
        ),
      RequestedClose: ($) => $.evolve({ open: false }),
      Submitted: ($, { name: typed }) => {
        const to = labelFrom(typed);
        if (to === undefined) {
          return $.evolve({
            problem: typed.trim() === "" ? text.nameNeeded : text.labelTooLong,
          });
        }
        return to === $.props.name
          ? $.evolve({ open: false })
          : $.evolve({ problem: null }).run(
              RenameLabel.make({ from: $.props.name, to }).pipe(
                Command.map((outcome) => FormMessage.Answered({ outcome }))
              )
            );
      },
    },
    view: (h, { open, problem }) =>
      Dialog(h, {
        onEmit: {
          RequestedClose: () => FormMessage.RequestedClose(),
          RequestedOpen: () => undefined,
          Settled: (settled) =>
            settled.open ? undefined : FormMessage.Closed(),
        },
        props: { open },
        view: (dialog) =>
          h.div(
            sheet(h, dialog, text.editLabel, [
              h.form
                .on("submit", ({ fields }) =>
                  FormMessage.Submitted({ name: fields.name ?? "" })
                )
                .children(
                  dialog
                    .initialFocus(h.input)
                    .attrs({
                      "aria-label": text.labelName,
                      autocapitalize: "none",
                      autocomplete: "off",
                      name: "name",
                      placeholder: text.labelName,
                      type: "text",
                      value: h.props.name,
                    })
                    .class(
                      "mt-4 h-13 w-full rounded-xl border border-line bg-bg px-3.5 text-[1.0625rem] text-fg"
                    ),
                  problem !== null &&
                    h.p
                      .attr("role", "alert")
                      .class("mt-2 text-[0.9375rem] text-notice leading-5.5")
                      .children(problem),
                  h.div
                    .class("mt-4 flex flex-wrap gap-2.5")
                    .children(
                      dialog
                        .close(h.button.class(sheetAnswer.plain))
                        .children(text.cancel),
                      h.button
                        .attr("type", "submit")
                        .disabled(h.isRunning(RenameLabel))
                        .class(sheetAnswer.main)
                        .children(text.save)
                    )
                ),
              h.button
                .attr("type", "button")
                .class(
                  "mt-2 flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl font-semibold text-text hover:bg-tint [&_svg]:text-soft"
                )
                .on("click", FormMessage.AskedRemove())
                .children(Icon(h, "trash"), text.deleteLabel),
            ])
          ),
      }),
  })
  .pipe(Component.provide(RenameLabel.layer));
