import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { PingoFace } from "#pingo";

const ToastMessage = UiSchema.TaggedEnum({
  Expired: {},
  /** Something just worked. A failure belongs next to what failed instead. */
  Said: { words: Schema.String },
  /** Something failed after it, so the confirmation would read as its own. */
  Withdrawn: {},
});

const Expire = Command.make("ExpireToast", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2.2 seconds"), ToastMessage.Expired())
);

/** The last short confirmation, for whoever shows it. The app hosts it once. */
export const Toast = Component.define({
  message: ToastMessage,
  model: Schema.Struct({ words: Schema.NullOr(Schema.String) }),
  name: "Toast",
  shares: { receives: ["Said", "Withdrawn"], value: ({ model }) => model },
}).make({
  init: () => ({ words: null }),
  update: {
    Expired: ($) => $.evolve({ words: null }),
    Said: ($, { words }) => $.evolve({ words }).run(Expire.make()),
    Withdrawn: ($) => $.evolve({ words: null }),
  },
});

export const toast = ToastMessage;

/** A short confirmation over whatever is on screen. */
export const ToastView = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "ToastView",
  reads: { toast: Toast },
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.div
      .class(
        "-translate-x-1/2 pointer-events-none fixed bottom-7 left-1/2 z-10 max-md:bottom-24"
      )
      .attr("role", "status")
      .children(
        h.reads.toast.words !== null &&
          h.div
            .class(
              "flex items-center gap-2 rounded-xl border border-toast-line bg-toast py-1.5 pr-4 pl-2 text-fg"
            )
            .children(
              h.span.class("size-9").children(PingoFace(h, h.id("drop"))),
              h.reads.toast.words
            )
      ),
});
