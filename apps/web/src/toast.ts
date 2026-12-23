import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { LetGo } from "#let-go";
import { MovingPingo } from "#mascot/face";
import { text } from "#text";
import { FocusNote, Undo, Undoable } from "#undo";

/** `wink` for a copy. A refusal or an end is `serious`: nothing to smile at. */
const Mood = Schema.Literals(["glad", "serious", "wink"]);

const ToastMessage = UiSchema.TaggedEnum({
  /** It faded out. */
  Cleared: {},
  ClickedUndo: {},
  Expired: {},
  /** Someone points at it or has the cursor on it, so it does not go away. */
  Held: {},
  Released: {},
  /**
   * Something just worked. A failure belongs next to what failed instead. With
   * `undo` it stays longer and offers the way back.
   */
  Said: { mood: Mood, undo: Schema.optional(Undoable), words: Schema.String },
  Undone: { words: Schema.String },
  /** Something failed after it, so the confirmation would read as its own. */
  Withdrawn: {},
});

/** Long enough to read the words, and then to notice a mistake. */
const WORDS_MILLIS = 2200;
const UNDO_MILLIS = 7000;

const Expire = Command.make(
  "ExpireToast",
  { args: { millis: Schema.Number }, mode: "switch" },
  ({ millis }) => Effect.as(Effect.sleep(millis), ToastMessage.Expired())
);
/** A little longer than the fade. */
const Clear = Command.make("ClearToast", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("300 millis"), ToastMessage.Cleared())
);

/** What the button offered until now stays as it is. */
const settle = (undo: Undoable | null) =>
  undo === null ? [] : [LetGo.make({ what: undo }).pipe(Command.asNoop)];

/**
 * The last short confirmation, for whoever shows it. The app hosts it once, and
 * provides `Undo` and `LetGo`.
 */
export const Toast = Component.define({
  message: ToastMessage,
  model: Schema.Struct({
    /** Whether it waits for whoever is about to answer. */
    held: Schema.Boolean,
    mood: Mood,
    /** False while it fades out, with the same words. */
    shown: Schema.Boolean,
    /** Grows each time something is said. */
    turn: Schema.Number,
    /** What its button undoes. */
    undo: Schema.NullOr(Undoable),
    words: Schema.NullOr(Schema.String),
  }),
  name: "Toast",
  shares: {
    receives: ["ClickedUndo", "Held", "Released", "Said", "Withdrawn"],
    value: ({ model }) => model,
  },
}).make({
  init: () => ({
    held: false,
    mood: "glad",
    shown: false,
    turn: 0,
    undo: null,
    words: null,
  }),
  subscriptions: ({ model }) =>
    model.undo === null
      ? []
      : [
          HtmlSubscription.shortcuts([
            {
              key: "z",
              message: ToastMessage.ClickedUndo(),
              mod: true,
              shift: false,
            },
          ]),
        ],
  update: {
    // Something may have been said since.
    Cleared: ($) => ($.model.shown ? $.model : $.evolve({ words: null })),
    ClickedUndo: ($) => {
      const { undo: what } = $.model;
      return what === null
        ? $.model
        : $.evolve({ undo: null }).run(
            Undo.make({ what }).pipe(
              Command.map((words) => ToastMessage.Undone({ words }))
            ),
            FocusNote.make({ id: what.id }).pipe(Command.asNoop)
          );
    },
    Expired: ($) =>
      $.model.held
        ? $.model
        : $.evolve({ shown: false, undo: null }).run(
            Clear.make(),
            ...settle($.model.undo)
          ),
    Held: ($) => $.evolve({ held: true }),
    Released: ($) =>
      $.evolve({ held: false }).run(Expire.make({ millis: WORDS_MILLIS })),
    Said: ($, { mood, undo = null, words }) =>
      $.evolve({
        held: false,
        mood,
        shown: true,
        turn: (turn) => turn + 1,
        undo,
        words,
      }).run(
        Expire.make({ millis: undo ? UNDO_MILLIS : WORDS_MILLIS }),
        ...settle($.model.undo)
      ),
    Undone: ($, { words }) =>
      $.evolve({ held: false, mood: "glad", shown: true, words }).run(
        Expire.make({ millis: WORDS_MILLIS })
      ),
    Withdrawn: ($) =>
      $.evolve({ shown: false, undo: null, words: null }).run(
        ...settle($.model.undo)
      ),
  },
});

export const toast = ToastMessage;

const ToastViewMessage = UiSchema.TaggedEnum({
  ClickedUndo: {},
  Entered: {},
  Left: {},
});

/** A short confirmation over whatever is on screen. */
export const ToastView = Html.component({
  message: ToastViewMessage,
  model: Schema.Null,
  name: "ToastView",
  reads: { toast: Toast },
}).make({
  init: () => null,
  update: {
    ClickedUndo: ($) => $.send(Toast, toast.ClickedUndo()),
    Entered: ($) => $.send(Toast, toast.Held()),
    Left: ($) => $.send(Toast, toast.Released()),
  },
  view: (h) => {
    const { mood, shown, turn, undo, words } = h.reads.toast;
    return h.div
      .class(
        "-translate-x-1/2 pointer-events-none fixed bottom-7 left-1/2 z-10 w-max max-w-[calc(100vw-1rem)] max-md:bottom-24"
      )
      .attr("role", "status")
      .children(
        words !== null &&
          h.div
            .class(
              "flex flex-wrap items-center gap-2 rounded-xl border border-toast-line bg-toast py-1.5 pr-4 pl-2 text-fg transition duration-swap ease-out motion-safe:starting:translate-y-2 starting:opacity-0",
              undo && "pointer-events-auto",
              !shown && "opacity-0 motion-safe:translate-y-2"
            )
            .on("pointerenter", () =>
              undo ? ToastViewMessage.Entered() : undefined
            )
            .on("pointerleave", () =>
              undo ? ToastViewMessage.Left() : undefined
            )
            .on("focusin", () =>
              undo ? ToastViewMessage.Entered() : undefined
            )
            .on("focusout", () => (undo ? ToastViewMessage.Left() : undefined))
            .children(
              h.span.class("size-9 flex-none").children(
                MovingPingo(h, h.id("drop"), {
                  holds: mood === "serious" ? "look" : null,
                  part: "toast",
                  plays: mood === "wink" ? { gesture: "copied", turn } : null,
                  quietly: true,
                })
              ),
              h.span.class("min-w-0").children(words),
              undo &&
                h.button
                  .attr("type", "button")
                  .class(
                    "-my-1.5 -mr-3 min-h-12 rounded-xl px-3.5 font-semibold text-accent"
                  )
                  // Leaves the cursor where it is.
                  .on("pointerdown", () => undefined, {
                    preventDefault: "always",
                  })
                  .on("click", ToastViewMessage.ClickedUndo())
                  .children(text.undo)
            )
      );
  },
});
