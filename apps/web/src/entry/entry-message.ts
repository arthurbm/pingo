import { Schema } from "effect";
import { UiSchema } from "effect/ui";

export const EntryMessage = UiSchema.TaggedEnum({
  ClickedActivate: {},
  ClickedAskAgain: {},
  ClickedCopy: { code: Schema.String },
  ClickedLostBrowsers: {},
  ClickedReopen: {},
  ClickedSignIn: {},
  ClickedSignOut: {},
  ClickedStored: { code: Schema.String },
  Copied: { worked: Schema.Boolean },
  /** The request on screen no longer waits. */
  Decided: {},
  Failed: {},
  /** The browser is already on its way to another page. */
  Leaving: {},
  ReceivedCode: { code: Schema.String },
  /** The recovery code worked, and this one takes its place. */
  Recovered: { code: Schema.String },
  RefusedCode: { tooMany: Schema.Boolean },
  ReplacedCode: {},
  SubmittedCode: { code: Schema.String },
});
