// biome-ignore-all lint/style/noExcessiveClassesPerFile: an error of the contract is one short class.
import { Schema } from "effect";

/** The request carries no login this deployment accepts. */
export class Unauthenticated extends Schema.TaggedError<Unauthenticated>()(
  "Unauthenticated",
  {},
  { httpApiStatus: 401 }
) {}

/** The person is signed in, but nobody allowed this browser to see their data. */
export class Unapproved extends Schema.TaggedError<Unapproved>()(
  "Unapproved",
  {},
  { httpApiStatus: 403 }
) {}

/**
 * Where a signed-in browser stands. Trust belongs to the browser, not to the
 * login, so signing in again changes nothing here.
 */
export const BrowserStatus = Schema.TaggedUnion({
  /** The owner has never activated a browser, so this one may be the first. */
  AwaitingActivation: {},
  /** The owner already has trusted browsers, and one of them must approve this. */
  AwaitingApproval: {},
  /** A personal browser with full access. */
  Trusted: {
    /** False until the owner confirms having stored the recovery code. */
    recoveryCodeStored: Schema.Boolean,
  },
});
export type BrowserStatus = typeof BrowserStatus.Type;

/** What the signed-in browser is to its owner. */
export const CurrentBrowser = Schema.Struct({
  /** Identifies the owner. Never changes, and is not a name to show. */
  owner: Schema.String,
  /**
   * Whether this is a trusted personal browser. Only then may it keep notes on
   * the device. A restricted browser keeps nothing.
   */
  personal: Schema.Boolean,
  status: BrowserStatus,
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

/** A single-use code, shown once. The server keeps only a hash of it. */
export const RecoveryCode = Schema.Struct({ recoveryCode: Schema.String });
export type RecoveryCode = typeof RecoveryCode.Type;

/** First activation happens once per owner, and it already did. */
export class AlreadyActivated extends Schema.TaggedError<AlreadyActivated>()(
  "AlreadyActivated",
  {},
  { httpApiStatus: 409 }
) {}

/** Another code replaced this one, for example in a second window. */
export class RecoveryCodeReplaced extends Schema.TaggedError<RecoveryCodeReplaced>()(
  "RecoveryCodeReplaced",
  {},
  { httpApiStatus: 409 }
) {}
