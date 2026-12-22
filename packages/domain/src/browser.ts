// biome-ignore-all lint/style/noExcessiveClassesPerFile: an error of the contract is one short class.
import { Schema } from "effect";
import { CollectionId } from "./collections.ts";

/** The request carries no login this deployment accepts. */
export class Unauthenticated extends Schema.TaggedError<Unauthenticated>()(
  "Unauthenticated",
  {},
  { httpApiStatus: 401 }
) {}

/** Known, but this browser may not do that. */
export class Unapproved extends Schema.TaggedError<Unapproved>()(
  "Unapproved",
  {},
  { httpApiStatus: 403 }
) {}

/** Where a browser stands. Its access outlives the login that gave it. */
export const BrowserStatus = Schema.TaggedUnion({
  /** Its **Restricted Session** reached its end. It may ask again. */
  AccessExpired: {},
  /** The owner ended its access. Nothing of theirs may stay here. */
  Ended: {
    /** Because the whole account is gone. */
    accountDeleted: Schema.optionalKey(Schema.Boolean),
  },
  /** It has no access yet. */
  New: {},
  /** A **Restricted Session**. It learns what it sees from `/api/live`. */
  Restricted: { expiresAt: Schema.Number },
  /** A personal browser with full access. */
  Trusted: {
    /** Always true. Apps from before ADR 0009 do not start without it. */
    recoveryCodeStored: Schema.optionalKey(Schema.Boolean),
  },
});
export type BrowserStatus = typeof BrowserStatus.Type;

/** A browser in terms its owner recognizes. `null` is something unknown. */
export const BrowserDescription = Schema.Struct({
  /** Such as "Chrome". */
  name: Schema.NullOr(Schema.String),
  /** Such as "Windows". */
  system: Schema.NullOr(Schema.String),
});
export type BrowserDescription = typeof BrowserDescription.Type;

/** What an approved browser may see. */
export const BrowserAccess = Schema.TaggedUnion({
  /** A trusted personal browser: every **Note**, and decisions about others. */
  Personal: {},
  /** A **Restricted Session**: the **Notes** in these, and nothing else. */
  Restricted: {
    collections: Schema.Array(CollectionId),
    expiresAt: Schema.Number,
  },
});
export type BrowserAccess = typeof BrowserAccess.Type;

/** A personal browser that got in after the last look of the one asking. */
export const Arrival = Schema.Struct({
  arrivedAt: Schema.Number,
  browser: BrowserDescription,
  /** As in `ApprovedBrowser`, to end its access. */
  id: Schema.String,
});
export type Arrival = typeof Arrival.Type;

/** A browser that can reach the owner's **Notes**. */
export const ApprovedBrowser = Schema.Struct({
  access: BrowserAccess,
  browser: BrowserDescription,
  /** Whether it has a live connection right now. */
  connected: Schema.Boolean,
  /** Whether it is the one asking. */
  current: Schema.Boolean,
  id: Schema.String,
  lastUsedAt: Schema.Number,
});
export type ApprovedBrowser = typeof ApprovedBrowser.Type;

/** What a browser is to its owner. */
export const CurrentBrowser = Schema.Struct({
  /** Identifies the owner. Never changes, and is not a name to show. */
  owner: Schema.String,
  /**
   * Whether this is a trusted personal browser. Only then may it keep notes on
   * the device. A restricted browser keeps nothing.
   */
  personal: Schema.Boolean,
  /** Whether it is a work browser, which can never be personal. */
  restricted: Schema.Boolean,
  status: BrowserStatus,
});
export type CurrentBrowser = typeof CurrentBrowser.Type;

/**
 * Whose page sends a request. A page of one owner can still be open after
 * another signed in, so the server refuses a request that names a different
 * owner than the one signed in, or none. ADR 0007 has the exceptions.
 */
export const OWNER_HEADER = "x-pingo-owner";
/** `OWNER_HEADER` for the live connection, which cannot carry headers. */
export const OWNER_PARAMETER = "owner";

/** Too many tries in a short time. Later ones are not even checked. */
export class TooManyAttempts extends Schema.TaggedError<TooManyAttempts>()(
  "TooManyAttempts",
  {
    /** How long until there is room again, at most. */
    seconds: Schema.Number,
  },
  { httpApiStatus: 429 }
) {}
