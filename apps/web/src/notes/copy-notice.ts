import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";

const CopyNoticeMessage = UiSchema.TaggedEnum({
  Copied: {
    /** Of the **Note**, for the button beside it. */
    id: Schema.String,
    /** By the keyboard, so the answer is there at once. */
    quick: Schema.optional(Schema.Boolean),
  },
  FailedCopy: {
    id: Schema.String,
    /** In an editor, which stays open and says so itself. */
    writing: Schema.optional(Schema.Boolean),
  },
  /** The check mark was there long enough. */
  Passed: {},
  /** The text to copy by hand is no longer selected. */
  WentOn: {},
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
      Schema.Struct({
        attempt: Schema.Number,
        id: Schema.String,
        writing: Schema.Boolean,
      })
    ),
  }),
  name: "CopyNotice",
  shares: {
    receives: ["Copied", "FailedCopy", "WentOn"],
    value: ({ model }) => model,
  },
}).make({
  init: () => ({ copied: null, failed: null }),
  update: {
    Copied: ($, { id, quick = false }) =>
      $.evolve({ copied: { id, quick }, failed: null }).run(Pass.make()),
    FailedCopy: ($, { id, writing = false }) =>
      $.evolve({
        copied: null,
        failed: (failed) => ({
          attempt: (failed?.attempt ?? 0) + 1,
          id,
          writing,
        }),
      }),
    Passed: ($) => $.evolve({ copied: null }),
    WentOn: ($) => $.evolve({ failed: null }),
  },
});

export const copyNotice = CopyNoticeMessage;
