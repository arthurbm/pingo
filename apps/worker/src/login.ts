import { env, waitUntil } from "cloudflare:workers";
import { SIGN_IN_PATH } from "@pingo/domain";
import { betterAuth } from "better-auth";
import { networkOf } from "./network.ts";
import { addressToKeep, refusalOf } from "./sign-up.ts";

const DAY = 60 * 60 * 24;

/** The only way in. No other route of Better Auth may create a login. */
const isFromGoogle = (
  context: {
    readonly params?: Record<string, string | undefined> | undefined;
    readonly path?: string;
  } | null
) => context?.path === "/callback/:id" && context.params?.id === "google";

/**
 * Better Auth, reduced to Google sign-in. It knows who
 * somebody is. What a browser may see is decided in the owner's object.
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
      ipAddress: { disableIpTracking: true },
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
          // Nothing uses where a login came from, so it is not kept.
          before: (session, context) =>
            Promise.resolve(
              isFromGoogle(context) && {
                data: {
                  ...session,
                  ipAddress: "",
                  signInMethod: "google",
                  userAgent: "",
                },
              }
            ),
        },
      },
    },
    onAPIError: { errorURL: SIGN_IN_PATH },
    // Its own writes to D1 for every request. See apps/web/limits.ts for ours.
    rateLimit: { enabled: false },
    secret: env.BETTER_AUTH_SECRET,
    session: {
      additionalFields: {
        // The browser that uses it. See browser-owners.ts.
        browser: { input: false, required: false, type: "string" },
        // Always "google", except in what is left from before ADR 0009.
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
        mapProfileToUser: async (profile) => ({
          email: await addressToKeep(profile),
          // Pingo shows neither, so it does not keep them.
          image: "",
          name: "",
        }),
        prompt: "select_account",
        scope: ["openid", "email"],
      },
    },
    telemetry: { enabled: false },
    trustedOrigins: [env.APP_ORIGIN],
    user: {
      validateUserInfo: ({ source }, { headers }) => {
        const isGoogle = source.oauth?.providerId === "google";
        if (isGoogle && source.action === "sign-in") {
          return;
        }
        // Nobody can add a second way in to an account.
        return isGoogle && source.action === "create-user"
          ? refusalOf(
              source.oauth?.profile ?? {},
              networkOf({ headers: headers ?? new Headers() })
            )
          : { error: "not_allowed" };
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
 * Removes what nothing else would. D1 cannot write a person and their Google
 * account in one transaction, and a person without one would be in the way of
 * their next try. The age leaves alone a sign-in that is still between the two.
 */
export const removeLeftovers = () =>
  env.IDENTITY.batch([
    env.IDENTITY.prepare(
      `DELETE FROM user WHERE createdAt < ?1
        AND NOT EXISTS (SELECT 1 FROM account WHERE account.userId = user.id)`
    ).bind(new Date(Date.now() - 60_000).toISOString()),
    env.IDENTITY.prepare(
      "DELETE FROM browser_owner WHERE forget_at <= ?1"
    ).bind(Date.now()),
    env.IDENTITY.prepare("DELETE FROM attempt WHERE until <= ?1").bind(
      Date.now()
    ),
    env.IDENTITY.prepare(
      "DELETE FROM work_request WHERE expires_at <= ?1"
    ).bind(Date.now() - 24 * 60 * 60 * 1000),
    // Addresses that Better Auth counted here before ADR 0010.
    env.IDENTITY.prepare("DELETE FROM rateLimit"),
  ]);
