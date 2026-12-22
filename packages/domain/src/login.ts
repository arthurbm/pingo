import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { TooManyAttempts } from "./browser.ts";

/** Where Google sends a browser that could not sign in, with `?error=`. */
export const SIGN_IN_PATH = "/sign-in";

/** The `error` of a Google account that nobody invited. */
export const INVITATION_REQUIRED = "invitation_required";

const Email = Schema.String.check(
  Schema.isMaxLength(254),
  Schema.isPattern(/^[^\s@]+@[^\s@]+$/u)
);

/** Signs a work browser in, with the PIN that was emailed. */
export const PinSignIn = Schema.Struct({
  email: Email,
  pin: Schema.String.check(Schema.isPattern(/^\d{6}$/u)),
});

/**
 * Not the PIN of that address, or no longer. It never says which, nor whether
 * the address has an account.
 */
export class PinRefused extends Schema.TaggedError<PinRefused>()(
  "PinRefused",
  {},
  { httpApiStatus: 422 }
) {}

/**
 * Signing in and out. The Worker answers these from Better Auth and serves no
 * other route of it, besides Google's own return to `/api/auth/callback/google`.
 */
export const LoginApi = HttpApi.make("login").add(
  HttpApiGroup.make("login")
    .add(
      /** Starts a Google sign-in. The browser must then open `url`. */
      HttpApiEndpoint.post("start", "/sign-in/social", {
        success: Schema.Struct({ url: Schema.String }),
      })
    )
    .add(
      /**
       * Emails a PIN to someone who has an account. The answer is the same for
       * anyone else, and also when the email could not be sent.
       */
      HttpApiEndpoint.post("sendPin", "/email-otp/send-verification-otp", {
        error: TooManyAttempts,
        payload: Schema.Struct({ email: Email }),
        success: Schema.Struct({}),
      })
    )
    .add(
      /**
       * Such a login only ever allows asking for a **Restricted Session**. It
       * never activates, recovers or approves anything.
       */
      HttpApiEndpoint.post("signInWithPin", "/sign-in/email-otp", {
        error: [PinRefused, TooManyAttempts],
        payload: PinSignIn,
        success: Schema.Struct({}),
      })
    )
    .add(
      /** Whose login this browser has. `null` when signed out. */
      HttpApiEndpoint.get("current", "/get-session", {
        success: Schema.NullOr(Schema.Struct({ email: Schema.String })),
      })
    )
    .add(
      HttpApiEndpoint.post("end", "/sign-out", {
        success: Schema.Struct({ success: Schema.Boolean }),
      })
    )
    .prefix("/api/auth")
);
