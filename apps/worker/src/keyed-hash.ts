import { env } from "cloudflare:workers";

const encoder = new TextEncoder();

/**
 * Hashes something guessable, such as a code or an address, so that whoever
 * reads the database cannot find it by trying every one: that needs the secret
 * of the deployment too. `purpose` keeps equal values of two kinds apart.
 */
export const keyedHash = async (
  purpose: string,
  value: string
): Promise<string> => {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.BETTER_AUTH_SECRET),
    { hash: "SHA-256", name: "HMAC" },
    false,
    ["sign"]
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(`${purpose}:${value}`))
  ).toHex();
};
