import { Effect } from "effect";

/** Crockford's base 32: no I, L, O or U, which are easy to misread on paper. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** 125 random bits. */
const LENGTH = 25;
const GROUPS = /.{5}(?=.)/gu;
const SEPARATORS = /[^0-9A-Z]/gu;
/** The most that Workers allow. */
const ITERATIONS = 100_000;

/** What the server keeps of a recovery code. */
export interface RecoveryCodeHash {
  readonly hash: string;
  readonly salt: string;
}

const derive = async (code: string, salt: Uint8Array<ArrayBuffer>) => {
  const typed = code
    .toUpperCase()
    .replaceAll(SEPARATORS, "")
    .replaceAll("O", "0")
    .replaceAll(/[IL]/gu, "1");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(typed),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { hash: "SHA-256", iterations: ITERATIONS, name: "PBKDF2", salt },
      key,
      256
    )
  );
};

/** Makes a code to show once, and the hash to keep. */
export const issueRecoveryCode = Effect.promise(async () => {
  const code = Array.from(
    crypto.getRandomValues(new Uint8Array(LENGTH)),
    (byte) => ALPHABET[byte % ALPHABET.length]
  )
    .join("")
    .replaceAll(GROUPS, "$&-");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(code, salt);
  return { code, kept: { hash: hash.toHex(), salt: salt.toHex() } };
});

/** Whether this is the code behind `kept`, however it was typed. */
export const isRecoveryCode = (code: string, kept: RecoveryCodeHash) =>
  Effect.promise(async () =>
    crypto.subtle.timingSafeEqual(
      await derive(code, Uint8Array.fromHex(kept.salt)),
      Uint8Array.fromHex(kept.hash)
    )
  );
