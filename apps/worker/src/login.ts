import { env, waitUntil } from "cloudflare:workers";
import { INVITATION_REQUIRED, SIGN_IN_PATH } from "@pingo/domain";
import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins/email-otp";
import { acceptInvitation } from "./invitation.ts";
import { keyedHash } from "./keyed-hash.ts";
import { acceptedLanguages, languageFrom } from "./language.ts";
import { sendPinEmail } from "./pin-email.ts";

const DAY = 60 * 60 * 24;

/** The two ways in. No other route of Better Auth may create a login. */
const methodOf = (
  context: {
    readonly params?: Record<string, string | undefined> | undefined;
    readonly path?: string;
  } | null
) => {
  if (context?.path === "/callback/:id" && context.params?.id === "google") {
    return "google";
  }
  return context?.path === "/sign-in/email-otp" ? "email-pin" : undefined;
};

/**
 * Better Auth, reduced to Google sign-in for invited people and to an email PIN
 * for work browsers of people who already have an account. It knows who somebody
 * is and how they proved it. What a browser may see is decided in the owner's object.
 *
 * It has routes that must never be served, so only login-routes.ts hands it a
 * request. identity.ts only asks it whose login a request carries.
 */
const makeLogin = () =>
  betterAuth({
    account: {
      accountLinking: { disableImplicitLinking: true, enabled: false },
      updateAccountOnSignIn: false,
    },
    advanced: {
      backgroundTasks: { handler: (task) => waitUntil(task) },
      // Better Auth only offers `__Secure-`. This is `__Host-`, which no other
      // subdomain can set or receive.
      cookiePrefix: "__Host-pingo",
      defaultCookieAttributes: {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure: true,
      },
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      useSecureCookies: false,
    },
    basePath: "/api/auth",
    baseURL: env.APP_ORIGIN,
    database: env.IDENTITY,
    databaseHooks: {
      account: {
        create: {
          // Pingo never calls Google on someone's behalf.
          before: (account) =>
            Promise.resolve({
              data: {
                ...account,
                accessToken: null,
                idToken: null,
                refreshToken: null,
              },
            }),
        },
      },
      session: {
        create: {
          // Nothing uses where a login came from, so it is not kept. How it was
          // made decides what it can be allowed. See `sessionOf`.
          before: (session, context) => {
            const signInMethod = methodOf(context);
            return Promise.resolve(
              signInMethod !== undefined && {
                data: {
                  ...session,
                  ipAddress: "",
                  signInMethod,
                  userAgent: "",
                },
              }
            );
          },
        },
      },
    },
    onAPIError: { errorURL: SIGN_IN_PATH },
    plugins: [
      emailOTP({
        allowedAttempts: 3,
        disableSignUp: true,
        expiresIn: 10 * 60,
        otpLength: 6,
        rateLimit: { max: 5, window: 60 },
        sendVerificationOTP: ({ email, otp }, context) =>
          sendPinEmail(
            email,
            otp,
            languageFrom(
              acceptedLanguages(
                context?.headers?.get("accept-language") ?? null
              )
            )
          ),
        // The plugin's own hash has no key, and there are only a million PINs.
        storeOTP: { hash: (pin) => keyedHash("pin", pin) },
      }),
    ],
    rateLimit: {
      customRules: { "/sign-in/social": { max: 20, window: 60 } },
      enabled: true,
      max: 100,
      storage: "database",
      window: 60,
    },
    secret: env.BETTER_AUTH_SECRET,
    session: {
      additionalFields: {
        signInMethod: { input: false, required: true, type: "string" },
      },
      cookieCache: { enabled: false },
      expiresIn: 30 * DAY,
      updateAge: DAY,
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        disableDefaultScope: true,
        disableIdTokenSignIn: true,
        includeGrantedScopes: false,
        // Pingo shows neither, so it does not keep them.
        mapProfileToUser: () => ({ image: "", name: "" }),
        prompt: "select_account",
        scope: ["openid", "email"],
      },
    },
    telemetry: { enabled: false },
    trustedOrigins: [env.APP_ORIGIN],
    user: {
      validateUserInfo: ({ source }) => {
        if (source.oauth?.providerId !== "google") {
          return { error: INVITATION_REQUIRED };
        }
        if (source.action === "sign-in") {
          return;
        }
        return source.action === "create-user"
          ? acceptInvitation(env.IDENTITY, source.oauth.profile ?? {})
          : { error: INVITATION_REQUIRED };
      },
    },
    verification: { storeIdentifier: "hashed" },
  });

let made: ReturnType<typeof makeLogin> | undefined;

/** One per isolate, because each new one inspects the database again. */
export const login = () => {
  made ??= makeLogin();
  return made;
};

/**
 * Removes people left without a Google account. D1 cannot write both in one
 * transaction, and the leftover would refuse that person forever. The age
 * leaves alone a sign-in that is still between its two writes.
 */
export const removeHalfCreatedPeople = () =>
  env.IDENTITY.prepare(
    `DELETE FROM user WHERE createdAt < ?1
      AND NOT EXISTS (SELECT 1 FROM account WHERE account.userId = user.id)`
  )
    .bind(new Date(Date.now() - 60_000).toISOString())
    .run();
