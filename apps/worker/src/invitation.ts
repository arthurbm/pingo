import { INVITATION_REQUIRED } from "@pingo/domain";
import { Option, Schema } from "effect";

const REFUSED = { error: INVITATION_REQUIRED };

/**
 * What Google says, in the ID token, of a person whose address it verified. The
 * claims of anyone else do not fit.
 */
const Verified = Schema.Struct({
  email: Schema.String,
  email_verified: Schema.Literal(true),
  /** The organization that manages the account, if one does. */
  hd: Schema.optional(Schema.NullOr(Schema.String)),
  sub: Schema.String,
});
const decodeProfile = Schema.decodeUnknownOption(Verified);

/**
 * Whether Google can vouch that this person owns the address today. For any
 * other address it only knows that they did when the account was created.
 */
const ownsAddress = ({ email, hd }: typeof Verified.Type) =>
  email.toLowerCase().endsWith("@gmail.com") || typeof hd === "string";

/**
 * Uses the invitation of a new person. The first Google identity to arrive
 * keeps it, and the same identity may repeat a sign-in that failed halfway.
 */
export const acceptInvitation = async (
  identity: D1Database,
  /** Unchecked, as it came from Google. */
  claims: unknown
): Promise<undefined | typeof REFUSED> => {
  const profile = Option.getOrUndefined(decodeProfile(claims));
  if (!(profile && ownsAddress(profile))) {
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
