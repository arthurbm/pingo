import { env } from "cloudflare:workers";
import { Effect } from "effect";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { invite, mailbox, makeClient } from "./client.ts";

const run = Effect.runPromise;
type Client = ReturnType<typeof makeClient>;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const SIX_DIGITS = /\d{6}/u;

const mail = mailbox();
beforeEach(() => mail.empty());
afterEach(() => {
  vi.useRealTimers();
});

/** Somebody who already signed in with Google elsewhere. */
const withAccount = async (email: string) => {
  await invite(email);
  await makeClient().signIn(email);
};

const post = async (client: Client, path: string, body: object) => {
  const response = await client.fetch(`/api/auth${path}`, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  return {
    body: await response.text(),
    headers: [...response.headers.keys()],
    status: response.status,
  };
};
const send = (client: Client, email: string) =>
  post(client, "/email-otp/send-verification-otp", { email });
const enter = (client: Client, email: string, pin: string) =>
  post(client, "/sign-in/email-otp", { email, pin });

const other = (pin: string) => (pin === "123456" ? "654321" : "123456");

const REFUSED = {
  body: '{"_tag":"PinRefused"}',
  headers: ["cache-control", "content-type"],
  status: 422,
};

it("signs in someone who has an account, with the PIN from the email", async () => {
  await withAccount("ana@example.com");
  const work = makeClient();

  await run(work.login.sendPin({ payload: { email: "Ana@Example.com" } }));
  const { message, pin } = await mail.next();
  const answer = await enter(work, "ana@example.com", pin);

  expect(answer).toMatchObject({ body: "{}", status: 200 });
  expect(await run(work.login.current())).toEqual({ email: "ana@example.com" });
  expect(message).toMatchObject({
    from: { email: "login@pingonotes.com" },
    to: "ana@example.com",
  });
  expect(message.subject).not.toContain(pin);
  // It works once.
  expect(await enter(makeClient(), "ana@example.com", pin)).toEqual(REFUSED);
});

it("answers the same for an address without an account", async () => {
  await withAccount("bia@example.com");
  await invite("convidada@example.com");
  const known = makeClient();
  const unknown = makeClient();

  const asked = await send(known, "bia@example.com");
  const { pin } = await mail.next();
  expect(await send(unknown, "ninguem@example.com")).toEqual(asked);
  // Invited is not enough: only Google creates an account.
  expect(await send(makeClient(), "convidada@example.com")).toEqual(asked);

  const wrong = await enter(known, "bia@example.com", other(pin));
  expect(wrong).toEqual(REFUSED);
  expect(await enter(unknown, "ninguem@example.com", pin)).toEqual(wrong);
  expect(mail.sent()).toBe(1);
  const { results } = await env.IDENTITY.prepare(
    "SELECT 1 FROM user WHERE email IN (?1, ?2)"
  )
    .bind("ninguem@example.com", "convidada@example.com")
    .all();
  expect(results).toEqual([]);
});

it("refuses a PIN after three wrong ones or ten minutes, without saying why", async () => {
  await withAccount("caio@example.com");
  const work = makeClient();
  await send(work, "caio@example.com");
  const { pin } = await mail.next();
  const tries = [other(pin), other(pin), other(pin), pin, pin];
  const answers: unknown[] = [];
  for (const typed of tries) {
    // biome-ignore lint/performance/noAwaitInLoops: each try counts for the next.
    answers.push(await enter(work, "caio@example.com", typed));
  }
  expect(answers).toEqual(tries.map(() => REFUSED));

  const later = makeClient();
  await send(later, "caio@example.com");
  const { pin: next } = await mail.next();
  vi.useFakeTimers({ now: Date.now() + 10 * MINUTE + 1000, toFake: ["Date"] });
  expect(await enter(later, "caio@example.com", next)).toEqual(REFUSED);
});

it("takes as long to answer a PIN that was never sent", async () => {
  await withAccount("bento@example.com");
  const work = makeClient();
  await send(work, "bento@example.com");
  const { pin } = await mail.next();
  // The one place where the wait is real. See setup.ts.
  const wait = vi
    .mocked(scheduler.wait)
    .mockImplementation(
      (millis) => new Promise((resolve) => setTimeout(resolve, millis))
    );
  const timed = async (email: string, typed: string) => {
    const started = performance.now();
    const answer = await enter(makeClient(), email, typed);
    return { answer, took: performance.now() - started };
  };

  const tries = await Promise.all([
    timed("ninguem@example.com", pin),
    timed("bento@example.com", other(pin)),
  ]);

  wait.mockResolvedValue(undefined);
  expect(tries.map(({ answer }) => answer)).toEqual([REFUSED, REFUSED]);
  // A timer may be a moment early.
  expect(Math.min(...tries.map(({ took }) => took))).toBeGreaterThan(390);
});

it("stores a PIN only as a hash that needs the secret", async () => {
  await withAccount("duda@example.com");
  await send(makeClient(), "duda@example.com");
  const { pin } = await mail.next();

  const stored = JSON.stringify(
    (await env.IDENTITY.prepare("SELECT * FROM verification").all()).results
  );
  const plain = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin))
  );

  expect(stored).toContain('"value":"');
  expect(stored).not.toContain(`"${pin}`);
  expect(stored).not.toContain(plain.toHex());
  expect(stored).not.toContain(
    plain.toBase64({ alphabet: "base64url", omitPadding: true })
  );
  expect(stored).not.toContain("duda");
});

it("sends one address five PINs an hour, whoever asks, and says nothing", async () => {
  await withAccount("eva@example.com");
  const answers: unknown[] = [];
  for (let asked = 0; asked < 7; asked += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: the order decides which one is dropped.
    answers.push(await send(makeClient(), "eva@example.com"));
  }
  await vi.waitFor(() => expect(mail.sent()).toBe(5));
  expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1);

  vi.useFakeTimers({ now: Date.now() + HOUR + 1000, toFake: ["Date"] });
  await send(makeClient(), "eva@example.com");
  await vi.waitFor(() => expect(mail.sent()).toBe(6));
});

it("limits how many PINs one client asks for", async () => {
  const work = makeClient();
  const statuses: number[] = [];
  for (let asked = 0; asked < 21; asked += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: the order decides which one is refused.
    statuses.push((await send(work, `p${asked}@example.com`)).status);
  }

  expect(statuses).toEqual([...Array.from({ length: 20 }, () => 200), 429]);
});

it("tells only the operator when an email cannot be delivered", async () => {
  await withAccount("fred@example.com");
  const work = makeClient();
  const fine = await send(work, "fred@example.com");
  const { pin } = await mail.next();
  mail.failNext("E_RECIPIENT_PLAN_RESTRICTED");
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

  expect(await send(work, "fred@example.com")).toEqual(fine);

  await vi.waitFor(() => expect(log).toHaveBeenCalled());
  const logged = JSON.stringify(log.mock.calls);
  log.mockRestore();
  expect(logged).toContain("E_RECIPIENT_PLAN_RESTRICTED");
  expect(logged).not.toContain("fred");
  expect(logged).not.toMatch(SIX_DIGITS);
  expect(logged).not.toContain(pin);
});
