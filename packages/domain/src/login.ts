import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { TooManyAttempts, Unauthenticated } from "./browser.ts";
import { WorkRequestId } from "./work.ts";

/** Where Google sends a browser that could not sign in, with `?error=`. */
export const SIGN_IN_PATH = "/sign-in";

/** The `error` of somebody whose address Google did not verify. */
export const EMAIL_NOT_VERIFIED = "email_not_verified";
/** The `error` of somebody new when the operator allows no more accounts. */
export const ACCOUNTS_FULL = "accounts_full";
/** The `error` of somebody new after many others from the same address. */
export const TOO_MANY_ACCOUNTS = "too_many_accounts";
/** The `error` of somebody whose address asked for too much in a minute. */
export const TOO_MANY_REQUESTS = "too_many_requests";

/**
 * Signing in and out. The Worker answers these from Better Auth and serves no
 * other route of it, besides Google's own return to `/api/auth/callback/google`.
 */
export const LoginApi = HttpApi.make("login").add(
  HttpApiGroup.make("login")
    .add(
      /**
       * Starts a Google sign-in. The browser must then open `url`. Whoever
       * scanned a QR code comes back to that `request`.
       */
      HttpApiEndpoint.post("start", "/sign-in/social", {
        error: TooManyAttempts,
        payload: Schema.Struct({ request: Schema.optionalKey(WorkRequestId) }),
        success: Schema.Struct({ url: Schema.String }),
      })
    )
    .add(
      /** Whose login this browser has. `null` when signed out. */
      HttpApiEndpoint.get("current", "/get-session", {
        success: Schema.NullOr(Schema.Struct({ email: Schema.String })),
      })
    )
    .add(
      /** Refused for a page of another person than the one signed in. */
      HttpApiEndpoint.post("end", "/sign-out", {
        error: [Unauthenticated, TooManyAttempts],
        success: Schema.Struct({ success: Schema.Boolean }),
      })
    )
    .prefix("/api/auth")
);
