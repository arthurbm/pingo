/**
 * Invites the address in the first parameter. The operator's command runs it.
 * Inviting twice changes nothing and tells whether somebody already joined.
 */
export const INVITE = `INSERT INTO invitation (email, invited_at)
  VALUES (lower(trim(?1)), unixepoch() * 1000)
  ON CONFLICT (email) DO UPDATE SET email = excluded.email
  RETURNING subject IS NOT NULL AS used`;
