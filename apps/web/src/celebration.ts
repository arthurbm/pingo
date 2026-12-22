import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { clearCode } from "#entry/let-in";
import { flyPlane, middleOf } from "#flight";
import { MovingPingo } from "#mascot/face";
import { Arrivals } from "#notes/arrivals";
import { firstDelivery } from "#notes/first-delivery";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { text } from "#text";
import { whenDrawn } from "#when-drawn";

/** Something rare enough for Pingo to jump for joy. */
const Occasion = Schema.Literals(["connected", "firstDelivery"]);

const CelebrationMessage = UiSchema.TaggedEnum({
  /** Other browsers wrote these. */
  Arrived: { ids: Schema.Array(Schema.String) },
  Began: { occasion: Occasion },
  Changed: {},
  /** It faded out. */
  Cleared: {},
  Ended: {},
  /** It was no first time. */
  Passed: {},
});

/** His jump and a moment to read the words. */
const LASTS = "3400 millis";

const End = Command.make("EndCelebration", { mode: "switch" }, () =>
  Effect.as(Effect.sleep(LASTS), CelebrationMessage.Ended())
);
/** A little longer than the fade. */
const Clear = Command.make("ClearCelebration", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("300 millis"), CelebrationMessage.Cleared())
);

/** Brings a plane to the card that just came. */
const bring = (card: Element) => {
  const to = middleOf(card.getBoundingClientRect());
  flyPlane({ x: to.x - 280, y: -40 }, to, "lands");
};

/** The notes are on screen, where the code of the computer was. */
const Uncover = Command.make("UncoverNotes", {}, () => Effect.sync(clearCode))
  .make()
  .pipe(Command.asNoop);

/**
 * Whether this is the first delivery, which happens once in a browser. A card
 * that waits behind the counter is no moment yet, so the next one can be it.
 */
const Welcome = Command.make(
  "WelcomeFirst",
  { args: { id: Schema.String } },
  Effect.fnUntraced(function* ({ id }) {
    let card: HTMLElement | undefined;
    yield* whenDrawn(`[data-item="${CSS.escape(id)}"]`, (drawn) => {
      card = drawn;
    });
    if (!(card && firstDelivery.isFirst())) {
      return CelebrationMessage.Passed();
    }
    bring(card);
    return CelebrationMessage.Began({ occasion: "firstDelivery" });
  })
);

const words = {
  connected: text.connectedHere,
  firstDelivery: text.firstDelivery,
};

/**
 * Pingo's jump over the notes, for a computer that a phone just let in and for
 * the first **Note** from another device. It is a picture on top: the notes are
 * there before it, they take every click under it, and it goes as soon as
 * something else opens.
 */
export const Celebration = Html.component({
  message: CelebrationMessage,
  model: Schema.Struct({
    occasion: Schema.NullOr(Occasion),
    /** False while it fades out, with the same words. */
    shown: Schema.Boolean,
    /** Whether the arrival of this computer was not celebrated yet. */
    waiting: Schema.Boolean,
  }),
  name: "Celebration",
  props: Schema.Struct({
    /** Whether a phone just let this computer in. */
    connected: Schema.Boolean,
    /** Whether this browser may remember that it had its first delivery. */
    personal: Schema.Boolean,
    /** Whether only the notes are on screen, with nobody writing. */
    quiet: Schema.Boolean,
  }),
  queries: {
    arrivals: {
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result)
          ? CelebrationMessage.Arrived({ ids: result.value })
          : undefined,
      query: Arrivals,
    },
    book: {
      args: () => ({}),
      onChange: () => CelebrationMessage.Changed(),
      query: LiveNotes,
    },
  },
})
  .make({
    init: ({ props }) => ({
      occasion: null,
      shown: false,
      waiting: props.connected,
    }),
    onPropsChange: ({ quiet }, before) =>
      before.quiet && !quiet ? CelebrationMessage.Ended() : undefined,
    update: {
      Arrived: ($, { ids }) => {
        const [id] = ids;
        return $.props.personal && $.props.quiet && id !== undefined
          ? $.run(Welcome.make({ id }))
          : $.model;
      },
      Began: ($, { occasion }) =>
        $.evolve({ occasion, shown: true }).run(End.make()),
      Changed: ($) =>
        // The notes come first.
        $.model.waiting && bookOf($.queries.book)?.complete
          ? $.evolve({
              occasion: "connected",
              shown: true,
              waiting: false,
            }).run(End.make(), Uncover)
          : $.model,
      Cleared: ($) => ($.model.shown ? $.model : $.evolve({ occasion: null })),
      Ended: ($) =>
        $.model.shown ? $.evolve({ shown: false }).run(Clear.make()) : $.model,
      Passed: ($) => $.model,
    },
    view: (h, { occasion, shown }) =>
      h.div
        .attr("role", "status")
        .class(
          "pointer-events-none fixed inset-x-0 bottom-22 z-9 flex justify-center max-md:bottom-40"
        )
        .children(
          occasion !== null &&
            h.div
              .class(
                "flex flex-col items-center transition duration-swap ease-out motion-safe:starting:translate-y-2 starting:opacity-0",
                !shown && "opacity-0 motion-safe:translate-y-2"
              )
              .children(
                h.span.class("size-26").children(
                  MovingPingo(h, h.id("joy"), {
                    ground: true,
                    part: "celebration",
                    plays: { gesture: "done", turn: 1 },
                  })
                ),
                h.p
                  .class(
                    "mt-2 rounded-xl border border-toast-line bg-toast px-4 py-2 font-semibold text-fg shadow-[0_14px_36px_var(--shadow)]"
                  )
                  .children(words[occasion])
              )
        ),
  })
  .pipe(Component.provide([Arrivals.layer, LiveNotes.layer]));
