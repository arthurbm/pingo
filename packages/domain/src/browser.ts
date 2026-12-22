import { Schema } from "effect";

/** What the signed-in browser is to its owner. */
export const CurrentBrowser = Schema.Struct({
  /** Identifies the owner. Never changes, and is not a name to show. */
  owner: Schema.String,
  /**
   * Whether this is a trusted personal browser. Only then may it keep notes on
   * the device. A restricted browser keeps nothing.
   */
  personal: Schema.Boolean,
});
export type CurrentBrowser = typeof CurrentBrowser.Type;

/**
 * Whose text a request carries. A browser can hold text of one owner after
 * another signed in, so the server refuses a request whose sender expects a
 * different owner than the one signed in.
 */
export const OWNER_HEADER = "x-pingo-owner";
/** `OWNER_HEADER` for the live connection, which cannot carry headers. */
export const OWNER_PARAMETER = "owner";
