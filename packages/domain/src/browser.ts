// biome-ignore-all lint/style/noExcessiveClassesPerFile: an error of the contract is one short class.
import { Schema } from "effect";
import { CollectionId } from "./collections.ts";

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
  /** Its **Restricted Session** reached its end. It may ask again. */
  AccessExpired: {},
  /** The owner has never activated a browser, so this one may be the first. */
  AwaitingActivation: {},
  /** It asked for access, and a trusted browser has not decided yet. */
  AwaitingApproval: {
    /** Two digits that the trusted browser shows too. */
    number: Schema.String,
  },
  /** A trusted browser ended its access. Nothing of the owner may stay here. */
  Ended: {},
  /** Nobody decided in time. It may ask again. */
  Expired: {},
  /** The owner has trusted browsers, and this one never asked to join them. */
  NotAsked: {},
  /** A trusted browser said no. It may ask again. */
  Refused: {},
  /** A **Restricted Session**. It learns what it sees from `/api/live`. */
  Restricted: { expiresAt: Schema.Number },
  /** A personal browser with full access. */
  Trusted: {
    /** False until the owner confirms having stored the recovery code. */
    recoveryCodeStored: Schema.Boolean,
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

/** How long a **Restricted Session** can last: 8 hours, 30 days or 90 days. */
export const AccessHours = Schema.Literals([8, 720, 2160]);
export type AccessHours = typeof AccessHours.Type;

/**
 * What the person approving gives. It must fit how the browser signed in: an
 * email PIN only ever gets `Restricted`, and Google only `Personal`.
 */
export const AccessChoice = Schema.TaggedUnion({
  Personal: {},
  Restricted: {
    collections: Schema.NonEmptyArray(CollectionId),
    hours: AccessHours,
  },
});
export type AccessChoice = typeof AccessChoice.Type;

/** A browser waiting for a trusted one to decide. */
export const AccessRequest = Schema.Struct({
  browser: BrowserDescription,
  /** Of this request, not of the browser. Asking again makes another. */
  id: Schema.String,
  /** The waiting browser shows the same two digits. */
  number: Schema.String,
  requestedAt: Schema.Number,
  /** Whether it signed in with an email PIN, so it can only be restricted. */
  restricted: Schema.Boolean,
});
export type AccessRequest = typeof AccessRequest.Type;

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

/** Somebody decided already, it expired or it never existed. */
export class RequestGone extends Schema.TaggedError<RequestGone>()(
  "RequestGone",
  {},
  { httpApiStatus: 409 }
) {}

/** The choice does not fit the request, or names an unknown **Collection**. */
export class AccessNotAllowed extends Schema.TaggedError<AccessNotAllowed>()(
  "AccessNotAllowed",
  {},
  { httpApiStatus: 422 }
) {}

/** What the signed-in browser is to its owner. */
export const CurrentBrowser = Schema.Struct({
  /** Identifies the owner. Never changes, and is not a name to show. */
  owner: Schema.String,
  /**
   * Whether this is a trusted personal browser. Only then may it keep notes on
   * the device. A restricted browser keeps nothing.
   */
  personal: Schema.Boolean,
  /** Whether it signed in with an email PIN, so it can never be personal. */
  restricted: Schema.Boolean,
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

/** Not the owner's current recovery code. Nothing changed. */
export class RecoveryCodeRefused extends Schema.TaggedError<RecoveryCodeRefused>()(
  "RecoveryCodeRefused",
  {},
  { httpApiStatus: 422 }
) {}

/** Too many recovery codes were tried. Later ones are not even checked. */
export class TooManyAttempts extends Schema.TaggedError<TooManyAttempts>()(
  "TooManyAttempts",
  {},
  { httpApiStatus: 429 }
) {}
