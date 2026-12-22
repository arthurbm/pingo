import { env } from "cloudflare:workers";
import {
  ACCOUNTS_FULL,
  EMAIL_NOT_VERIFIED,
  TOO_MANY_ACCOUNTS,
} from "@pingo/domain";
import { Effect } from "effect";
import { countAttempt } from "./attempts.ts";
import { PER_ADDRESS } from "./limits.ts";

/**
 * Who may open an account: anyone with a Google account. A person is the
 * `sub` of that account and never their address, which can change hands.
 */

/**
 * The address to keep for a person. Better Auth wants each only once, and would
 * take a new person for the one who had it before. Whoever comes later with the
 * same address is known by something that nobody can write to.
 */
export const addressToKeep = async ({
  email,
  sub,
}: {
  readonly email: string;
  readonly sub: string;
}) => {
  const other = await env.IDENTITY.prepare(
    `SELECT 1 FROM user JOIN account ON account.userId = user.id
      WHERE user.email = lower(?1) AND account.accountId <> ?2`
  )
    .bind(email, sub)
    .first();
  return other ? `${sub}@google.invalid` : email;
};

/** Whether this deployment has all the accounts its operator wants. */
const isFull = async () => {
  if (!env.MAX_ACCOUNTS) {
    return false;
  }
  const count = await env.IDENTITY.prepare(
    "SELECT COUNT(*) AS count FROM user"
  ).first<number>("count");
  // People who arrive in the same instant can pass it together.
  return (count ?? 0) >= Number(env.MAX_ACCOUNTS);
};

/** Why somebody new gets no account, if that is so. */
export const refusalOf = async (
  /** What Google says of them. */
  claims: Record<string, unknown>,
  /** Where from. See `networkOf`. */
  network: string
) => {
  if (claims.email_verified !== true) {
    return { error: EMAIL_NOT_VERIFIED };
  }
  if (await isFull()) {
    return { error: ACCOUNTS_FULL };
  }
  return Effect.runPromise(
    countAttempt("new-account", network, PER_ADDRESS.accounts).pipe(
      Effect.as(undefined),
      Effect.catchTag("TooManyAttempts", () =>
        Effect.succeed({ error: TOO_MANY_ACCOUNTS })
      )
    )
  );
};
