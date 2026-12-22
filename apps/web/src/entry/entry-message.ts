import { WorkRequestStatus } from "@pingo/domain";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";

export const EntryMessage = UiSchema.TaggedEnum({
  /** Asks once more, on the work computer. */
  ClickedAskAgain: {},
  ClickedReopen: {},
  ClickedSignIn: {},
  /** Back to the first question, which the server would not ask again. */
  ClickedStart: {},
  Failed: {
    /** How long a limit lasts, if that is why. */
    seconds: Schema.NullOr(Schema.Number),
  },
  /** What became of the request of this work computer. */
  Heard: { status: WorkRequestStatus },
  /** The browser is already on its way to another page. */
  Leaving: {},
});
