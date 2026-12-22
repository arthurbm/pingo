import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";

const CopyNoticeMessage = UiSchema.TaggedEnum({
  Copied: {
    /** Of the **Note**, for the button beside it. */
    id: Schema.optional(Schema.String),
    /** By the keyboard, so the answer is there at once. */
    quick: Schema.optional(Schema.Boolean),
  },
  FailedCopy: { id: Schema.String },
  /** The check mark was there long enough. */
  Passed: {},
});

/** How long a button says that it copied. */
const Pass = Command.make("PassCopied", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("1.2 seconds"), CopyNoticeMessage.Passed())
);

/**
 * What became of the last copy: the **Note** it was of, for a moment, or the one
 * whose text the person has to copy by hand, because the browser refused.
 * `attempt` grows with each failure. The app hosts it once.
 */
export const CopyNotice = Component.define({
  message: CopyNoticeMessage,
  model: Schema.Struct({
    copied: Schema.NullOr(
      Schema.Struct({ id: Schema.String, quick: Schema.Boolean })
    ),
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
  init: () => ({ copied: null, failed: null }),
  update: {
    Copied: ($, { id, quick = false }) => {
      const next = $.evolve({
        copied: id === undefined ? null : { id, quick },
        failed: null,
      });
      return id === undefined ? next : next.run(Pass.make());
    },
    FailedCopy: ($, { id }) =>
      $.evolve({
        copied: null,
        failed: (failed) => ({ attempt: (failed?.attempt ?? 0) + 1, id }),
      }),
    Passed: ($) => $.evolve({ copied: null }),
  },
});

export const copyNotice = CopyNoticeMessage;
