// biome-ignore-all lint/style/noExcessiveClassesPerFile: an error of the contract is one short class.
import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { TooManyAttempts } from "./browser.ts";
import { BrowserDescription } from "./browser-description.ts";
import { CollectionId } from "./collections.ts";

/**
 * A work computer asks for access with a QR code. The code holds only the ID of
 * a request that works once and for ten minutes. Whoever approves it gives
 * access to the browser that asked, and to nobody who saw the code.
 */

/** Where a phone answers a request. The QR code is this address and the ID. */
export const ALLOW_PATH = "/allow";

/** 128 random bits, so that nobody finds a request by trying. */
export const WorkRequestId = Schema.String.check(
  Schema.isPattern(/^[\w-]{22}$/u)
);

/** For a phone that cannot scan, as the person types it. */
export const WorkCode = Schema.String.check(Schema.isPattern(/^\d{8}$/u));

/** A request that waits, as the phone shows it before anyone decides. */
export const WorkRequest = Schema.Struct({
  browser: BrowserDescription,
  expiresAt: Schema.Number,
  id: WorkRequestId,
  /** The work computer shows the same two digits. */
  number: Schema.String,
});
export type WorkRequest = typeof WorkRequest.Type;

/** How long a **Restricted Session** can last: 8 hours, 30 days or 90 days. */
export const AccessHours = Schema.Literals([8, 720, 2160]);
export type AccessHours = typeof AccessHours.Type;

/** What the person approving gives. */
export const WorkAccess = Schema.Struct({
  collections: Schema.NonEmptyArray(CollectionId),
  hours: AccessHours,
});
export type WorkAccess = typeof WorkAccess.Type;

/**
 * Decided already, expired, answered by somebody else or never made. It does
 * not say which.
 */
export class RequestGone extends Schema.TaggedError<RequestGone>()(
  "RequestGone",
  {},
  { httpApiStatus: 409 }
) {}

/** The choice names an unknown **Collection**. The request goes on waiting. */
export class AccessNotAllowed extends Schema.TaggedError<AccessNotAllowed>()(
  "AccessNotAllowed",
  {},
  { httpApiStatus: 422 }
) {}

/** What the browser that asked may know, which is nothing about any person. */
export const WorkRequestStatus = Schema.TaggedUnion({
  /** Somebody let it in. `/api/browser` now tells it whose browser it is. */
  Approved: {},
  /** Nobody decided in time. */
  Expired: {},
  /** It asked for nothing. */
  None: {},
  /** Somebody said no. */
  Refused: {},
  Waiting: {
    code: WorkCode,
    expiresAt: Schema.Number,
    id: WorkRequestId,
    number: Schema.String,
  },
});
export type WorkRequestStatus = typeof WorkRequestStatus.Type;

/**
 * How a work computer asks. It needs no login and creates no account. Only the
 * browser that asked can see its request, because it is found by the browser's
 * own credential and not by anything in the QR code.
 */
export const WorkApi = HttpApi.make("work").add(
  HttpApiGroup.make("work")
    .add(
      /** Keeps the request that is waiting, if there is one. */
      HttpApiEndpoint.post("ask", "/request", {
        error: TooManyAttempts,
        success: WorkRequestStatus,
      })
    )
    .add(
      HttpApiEndpoint.get("current", "/request", {
        success: WorkRequestStatus,
      })
    )
    .prefix("/api/work")
);
