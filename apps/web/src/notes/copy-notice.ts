import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";

const CopyNoticeMessage = UiSchema.TaggedEnum({
  Copied: {},
  FailedCopy: { id: Schema.String },
});

/**
 * The **Note** whose text the person has to copy by hand, because the browser
 * refused. `attempt` grows with each failure. The app hosts it once.
 */
export const CopyNotice = Component.define({
  message: CopyNoticeMessage,
  model: Schema.Struct({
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
  init: () => ({ failed: null }),
  update: {
    Copied: ($) => $.evolve({ failed: null }),
    FailedCopy: ($, { id }) =>
      $.evolve({
        failed: (failed) => ({ attempt: (failed?.attempt ?? 0) + 1, id }),
      }),
  },
});

export const copyNotice = CopyNoticeMessage;
