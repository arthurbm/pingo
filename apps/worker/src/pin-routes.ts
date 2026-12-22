import { env, waitUntil } from "cloudflare:workers";
import { PinRefused, PinSignIn, TooManyAttempts } from "@pingo/domain";
import { Schema } from "effect";
import { keyedHash } from "./keyed-hash.ts";

/**
 * Signing in by email PIN, around Better Auth's own routes. They tell a known
 * address from an unknown one by their errors and by how long they take, and
 * they answer with the session token. Nothing of that leaves here.
 */

const HOUR = 60 * 60 * 1000;
/** PINs one address may be sent in an hour. Each allows three tries. */
const MOST_PER_ADDRESS = 5;
/** PINs one client may ask for in an hour, for any addresses. */
const MOST_PER_CLIENT = 20;
/**
 * How long every try takes to answer. Checking a real PIN writes to the
 * database and checking one that was never sent does not.
 */
const ANSWER_MILLIS = 400;

type Forward = (request: Request, body: object) => Promise<Response>;

const decodeAddress = Schema.decodeUnknownOption(
  PinSignIn.mapFields(({ email }) => ({ email }))
);
const decodeSignIn = Schema.decodeUnknownOption(PinSignIn);
const encodeRefused = Schema.encodeSync(PinRefused);
const encodeTooMany = Schema.encodeSync(TooManyAttempts);

const bodyOf = (request: Request): Promise<unknown> =>
  request.json().catch(() => undefined);
const invalid = () => new Response("Bad request", { status: 400 });
const tooMany = () =>
  Response.json(encodeTooMany(new TooManyAttempts()), { status: 429 });

/** Counts one more in this hour, in one step, and tells whether it fits. */
const fits = async (kind: string, value: string, most: number) => {
  const now = Date.now();
  const [, counted] = await env.IDENTITY.batch<{ count: number }>([
    env.IDENTITY.prepare("DELETE FROM pin_limit WHERE since <= ?1").bind(
      now - HOUR
    ),
    env.IDENTITY.prepare(
      `INSERT INTO pin_limit (key, since, count) VALUES (?1, ?2, 1)
        ON CONFLICT (key) DO UPDATE SET count = count + 1 RETURNING count`
    ).bind(await keyedHash(kind, value), now),
  ]);
  return (counted?.results[0]?.count ?? most) <= most;
};

/**
 * Emails a PIN if the address has an account. It answers before finding out,
 * so neither the answer nor its timing can depend on it.
 */
export const sendPin = async (
  request: Request,
  forward: Forward
): Promise<Response> => {
  const asked = decodeAddress(await bodyOf(request));
  if (asked._tag === "None") {
    return invalid();
  }
  const client = request.headers.get("cf-connecting-ip") ?? "";
  if (!(await fits("pin-client", client, MOST_PER_CLIENT))) {
    return tooMany();
  }
  const { email } = asked.value;
  const send = async () => {
    // Quietly, because somebody else may have used up what this address had.
    if (await fits("pin-address", email.toLowerCase(), MOST_PER_ADDRESS)) {
      const { status } = await forward(request, { email, type: "sign-in" });
      if (status !== 200) {
        console.error("pin_not_issued", status);
      }
    }
  };
  waitUntil(send());
  return Response.json({});
};

/** Every reason to refuse gets the same answer, after the same time. */
export const signInWithPin = async (
  request: Request,
  forward: Forward
): Promise<Response> => {
  const typed = decodeSignIn(await bodyOf(request));
  if (typed._tag === "None") {
    return invalid();
  }
  const { email, pin } = typed.value;
  const [answer] = await Promise.all([
    forward(request, { email, otp: pin }),
    scheduler.wait(ANSWER_MILLIS),
  ]);
  if (answer.status === 429) {
    return tooMany();
  }
  if (!answer.ok) {
    return Response.json(encodeRefused(new PinRefused()), { status: 422 });
  }
  const headers = new Headers();
  for (const cookie of answer.headers.getSetCookie()) {
    headers.append("set-cookie", cookie);
  }
  return Response.json({}, { headers });
};
