import { INVITATION_REQUIRED } from "@pingo/domain";

/**
 * Invites the address in the first parameter. The operator's command runs it.
 * Inviting twice changes nothing and tells whether somebody already joined.
 */
export const INVITE = `INSERT INTO invitation (email, invited_at)
  VALUES (lower(trim(?1)), unixepoch() * 1000)
  ON CONFLICT (email) DO UPDATE SET email = excluded.email
  RETURNING subject IS NOT NULL AS used`;

const REFUSED = { error: INVITATION_REQUIRED };

/** What Google says about the person signing in, from the ID token. */
interface GoogleProfile {
  readonly email?: unknown;
  readonly email_verified?: unknown;
  readonly hd?: unknown;
  readonly sub?: unknown;
}

/**
 * Whether Google can vouch that this person owns the address today. For any
 * other address it only knows that they did when the account was created.
 */
const ownsAddress = ({ email, email_verified, hd }: GoogleProfile) =>
  typeof email === "string" &&
  email_verified === true &&
  (email.toLowerCase().endsWith("@gmail.com") || typeof hd === "string");

/**
 * Uses the invitation of a new person. The first Google identity to arrive
 * keeps it, and the same identity may repeat a sign-in that failed halfway.
 */
export const acceptInvitation = async (
  identity: D1Database,
  profile: GoogleProfile
): Promise<undefined | typeof REFUSED> => {
  if (!ownsAddress(profile)) {
    return REFUSED;
  }
  const accepted = await identity
    .prepare(
      `UPDATE invitation SET subject = ?1
        WHERE email = lower(?2) AND (subject IS NULL OR subject = ?1)
        RETURNING 1`
    )
    .bind(profile.sub, profile.email)
    .first();
  return accepted ? undefined : REFUSED;
};
