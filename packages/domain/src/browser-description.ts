import { Schema } from "effect";

/** A browser in terms its owner recognizes. `null` is something unknown. */
export const BrowserDescription = Schema.Struct({
  /** Such as "Chrome". */
  name: Schema.NullOr(Schema.String),
  /** Such as "Windows". */
  system: Schema.NullOr(Schema.String),
});
export type BrowserDescription = typeof BrowserDescription.Type;
