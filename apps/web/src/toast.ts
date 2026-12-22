import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { MovingPingo } from "#mascot/face";

/** `wink` for a copy. A refusal or an end is `serious`: nothing to smile at. */
const Mood = Schema.Literals(["glad", "serious", "wink"]);

const ToastMessage = UiSchema.TaggedEnum({
  /** It faded out. */
  Cleared: {},
  Expired: {},
  /** Something just worked. A failure belongs next to what failed instead. */
  Said: { mood: Mood, words: Schema.String },
  /** Something failed after it, so the confirmation would read as its own. */
  Withdrawn: {},
});

const Expire = Command.make("ExpireToast", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2.2 seconds"), ToastMessage.Expired())
);
/** A little longer than the fade. */
const Clear = Command.make("ClearToast", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("300 millis"), ToastMessage.Cleared())
);

/** The last short confirmation, for whoever shows it. The app hosts it once. */
export const Toast = Component.define({
  message: ToastMessage,
  model: Schema.Struct({
    mood: Mood,
    /** False while it fades out, with the same words. */
    shown: Schema.Boolean,
    /** Grows each time something is said. */
    turn: Schema.Number,
    words: Schema.NullOr(Schema.String),
  }),
  name: "Toast",
  shares: { receives: ["Said", "Withdrawn"], value: ({ model }) => model },
}).make({
  init: () => ({ mood: "glad", shown: false, turn: 0, words: null }),
  update: {
    // Something may have been said since.
    Cleared: ($) => ($.model.shown ? $.model : $.evolve({ words: null })),
    Expired: ($) => $.evolve({ shown: false }).run(Clear.make()),
    Said: ($, { mood, words }) =>
      $.evolve({ mood, shown: true, turn: (turn) => turn + 1, words }).run(
        Expire.make()
      ),
    Withdrawn: ($) => $.evolve({ shown: false, words: null }),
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
  view: (h) => {
    const { mood, shown, turn, words } = h.reads.toast;
    return h.div
      .class(
        "-translate-x-1/2 pointer-events-none fixed bottom-7 left-1/2 z-10 max-md:bottom-24"
      )
      .attr("role", "status")
      .children(
        words !== null &&
          h.div
            .class(
              "flex items-center gap-2 rounded-xl border border-toast-line bg-toast py-1.5 pr-4 pl-2 text-fg transition duration-swap ease-out motion-safe:starting:translate-y-2 starting:opacity-0",
              !shown && "opacity-0 motion-safe:translate-y-2"
            )
            .children(
              h.span.class("size-9 flex-none").children(
                MovingPingo(h, h.id("drop"), {
                  holds: mood === "serious" ? "look" : null,
                  part: "toast",
                  plays: mood === "wink" ? { gesture: "copied", turn } : null,
                  quietly: true,
                })
              ),
              words
            )
      );
  },
});
