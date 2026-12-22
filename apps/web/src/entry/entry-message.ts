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
  ClickedWork: {},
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
  RefusedPin: { tooMany: Schema.Boolean },
  RefusedCode: { tooMany: Schema.Boolean },
  ReplacedCode: {},
  /** On its way, if the address has an account. */
  SentPin: { email: Schema.String },
  SubmittedEmail: { email: Schema.String },
  SubmittedPin: { email: Schema.String, pin: Schema.String },
  SubmittedCode: { code: Schema.String },
});
