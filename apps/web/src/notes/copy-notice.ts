import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { PingoFace } from "#pingo";
import { text } from "#text";

const CopyNoticeMessage = UiSchema.TaggedEnum({
  Copied: {},
  ExpiredNotice: {},
  FailedCopy: { id: Schema.String },
});

const Expire = Command.make("ExpireCopyNotice", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2.2 seconds"), CopyNoticeMessage.ExpiredNotice())
);

/** What the last copy did, for whoever shows it. The app hosts it once. */
export const CopyNotice = Component.define({
  message: CopyNoticeMessage,
  model: Schema.Struct({
    copied: Schema.Boolean,
    /** The **Note** to copy by hand. `attempt` grows with each failure. */
    failed: Schema.NullOr(
      Schema.Struct({ attempt: Schema.Number, id: Schema.String })
    ),
  }),
  name: "CopyNotice",
  shares: {
    receives: ["Copied", "FailedCopy"],
    value: ({ model }) => model,
  },
}).make({
  init: () => ({ copied: false, failed: null }),
  update: {
    Copied: ($) => $.evolve({ copied: true, failed: null }).run(Expire.make()),
    ExpiredNotice: ($) => $.evolve({ copied: false }),
    FailedCopy: ($, { id }) =>
      $.evolve({
        copied: false,
        failed: (failed) => ({ attempt: (failed?.attempt ?? 0) + 1, id }),
      }),
  },
});

export const copyNotice = CopyNoticeMessage;

/** A short confirmation over whatever is on screen. */
export const CopyToast = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "CopyToast",
  reads: { notice: CopyNotice },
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
        h.reads.notice.copied &&
          h.div
            .class(
              "flex items-center gap-2 rounded-xl border border-toast-line bg-toast py-1.5 pr-4 pl-2 text-fg"
            )
            .children(
              h.span.class("size-9").children(PingoFace(h, h.id("drop"))),
              text.copied
            )
      ),
});
