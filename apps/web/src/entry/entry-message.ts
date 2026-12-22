import { Schema } from "effect";
import { UiSchema } from "effect/ui";

export const EntryMessage = UiSchema.TaggedEnum({
  ClickedActivate: {},
  ClickedCopy: { code: Schema.String },
  ClickedReopen: {},
  ClickedSignIn: {},
  ClickedSignOut: {},
  ClickedStored: { code: Schema.String },
  Copied: { worked: Schema.Boolean },
  Failed: {},
  /** The browser is already on its way to another page. */
  Leaving: {},
  ReceivedCode: { code: Schema.String },
  ReplacedCode: {},
});
