import { env } from "cloudflare:workers";
import { Effect } from "effect";
import { expect, it } from "vitest";
import deployed from "../src/index.ts";
import { login } from "../src/login.ts";
import { makeClient, ORIGIN } from "./client.ts";

const run = Effect.runPromise;

/** What D1 holds about people. */
const storedPeople = async () => {
  const tables = await env.IDENTITY.batch(
    ["user", "account", "session"].map((table) =>
      env.IDENTITY.prepare(`SELECT * FROM ${table}`)
    )
  );
  return JSON.stringify(tables.map(({ results }) => results));
};

it("lets anyone in whose address Google verified, Gmail or not", async () => {
  const ana = makeClient();
  expect(await ana.signIn("ana@gmail.com")).toBe("/");
  const bia = makeClient();
  expect(await bia.signIn("bia@example.com", { workspace: null })).toBe("/");

  expect(await run(bia.api.browser.enter())).toMatchObject({
    status: { _tag: "Trusted" },
  });
  expect(await (await bia.connect()).next()).toMatchObject({
    collections: [],
    notes: [],
  });
});

it("refuses an address that Google did not verify and stores nothing", async () => {
  const stranger = makeClient();

  expect(
    await stranger.signIn("estranha@example.com", { emailVerified: false })
  ).toContain("/sign-in?error=email_not_verified");

  expect(await run(stranger.login.current())).toBeNull();
  expect(await storedPeople()).not.toContain("estranha");
  expect((await stranger.fetch("/api/browser")).status).toBe(401);
});

it("knows a person by the Google account and never by the address", async () => {
  const enter = async (email: string, subject: string) => {
    const client = makeClient();
    expect(await client.signIn(email, { subject })).toBe("/");
    return (await run(client.api.browser.enter())).owner;
  };
  const first = await enter("troca@example.com", "primeira");

  // The company gave the address to somebody else, who gets their own Pingo.
  const heir = await enter("troca@example.com", "herdeira");
  expect(heir).not.toBe(first);

  // Whoever had it before is still the same person, wherever they are now.
  expect(await enter("troca@example.com", "primeira")).toBe(first);
  expect(await enter("nova@example.com", "primeira")).toBe(first);
  expect(await enter("troca@example.com", "herdeira")).toBe(heir);
});

it("recovers when creating the account failed halfway", async () => {
  const caio = makeClient();
  await env.IDENTITY.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON account BEGIN SELECT RAISE(ABORT, 'down'); END"
  );
  expect(await caio.signIn("caio@example.com")).toContain("/sign-in?error=");
  await env.IDENTITY.exec("DROP TRIGGER fail");

  // The leftover is only removed once no sign-in can still be using it.
  await env.IDENTITY.prepare(
    "UPDATE user SET createdAt = '2026-01-01T00:00:00.000Z' WHERE email = ?1"
  )
    .bind("caio@example.com")
    .run();

  expect(await caio.signIn("caio@example.com")).toBe("/");
});

it("keeps Google's tokens and the session token to itself", async () => {
  const dora = makeClient();
  await dora.signIn("dora@example.com");

  const current = await dora.fetch("/api/auth/get-session");
  expect(await current.text()).toBe('{"email":"dora@example.com"}');
  expect(current.headers.get("cache-control")).toBe("no-store");
  const account = await env.IDENTITY.prepare(
    `SELECT accessToken, refreshToken, idToken, name, image FROM account
      JOIN user ON user.id = userId WHERE email = 'dora@example.com'`
  ).first();
  expect(account).toEqual({
    accessToken: null,
    idToken: null,
    image: "",
    name: "",
    refreshToken: null,
  });
});

it("sends the browser to Google with our callback and nothing else", async () => {
  const response = await makeClient().fetch("/api/auth/sign-in/social", {
    body: JSON.stringify({
      additionalParams: { hd: "evil.example" },
      callbackURL: "https://evil.example",
      provider: "github",
      scopes: ["https://www.googleapis.com/auth/drive"],
    }),
    method: "POST",
  });

  const { url } = (await response.json()) as { url: string };
  const { origin, searchParams } = new URL(url);
  expect(origin).toBe("https://accounts.google.com");
  expect(searchParams.get("redirect_uri")).toBe(
    `${ORIGIN}/api/auth/callback/google`
  );
  expect(searchParams.get("scope")?.split(" ").toSorted()).toEqual([
    "email",
    "openid",
  ]);
  expect(searchParams.has("hd")).toBe(false);
});

it("refuses every other route of Better Auth", async () => {
  const eva = makeClient();
  await eva.signIn("eva@example.com");
  const open = new Set([
    "GET /callback/:id",
    "GET /get-session",
    "POST /sign-in/social",
    "POST /sign-out",
  ]);
  const paths = Object.values(login().api).flatMap((endpoint) =>
    "path" in endpoint && typeof endpoint.path === "string"
      ? [endpoint.path]
      : []
  );
  expect(paths.length).toBeGreaterThan(20);

  const closed = [...new Set(paths)].flatMap((path) =>
    ["GET", "POST", "PUT", "PATCH", "DELETE"]
      .map((method) => `${method} ${path}`)
      .filter((route) => !open.has(route))
  );
  const answers = await Promise.all(
    closed.map(async (route) => {
      const [method = "", path = ""] = route.split(" ");
      const response = await eva.fetch(
        `/api/auth${path.replaceAll(/:\w+/gu, "google")}`,
        { method }
      );
      return `${response.status} ${route}`;
    })
  );

  expect(answers).toEqual(closed.map((route) => `404 ${route}`));
  expect((await eva.fetch("/api/auth/callback/github")).status).toBe(404);
  expect((await eva.fetch("/api/auth")).status).toBe(404);
  expect(await run(eva.login.current())).toEqual({ email: "eva@example.com" });
});

it("only acts for pages of the app", async () => {
  const fred = makeClient();
  await fred.signIn("fred@example.com");
  await run(fred.api.browser.enter());
  const foreign = { origin: "https://dev.pingo.test" };

  await expect(fred.connect(foreign)).rejects.toThrow("HTTP 403");
  await expect(fred.connect({ origin: "" })).rejects.toThrow("HTTP 403");
  const answers = await Promise.all(
    [
      "/api/auth/sign-in/social",
      "/api/auth/sign-out",
      "/api/browser/entry",
      "/api/work/request",
    ].map((path) => fred.fetch(path, { headers: foreign, method: "POST" }))
  );

  expect(answers.map(({ status }) => status)).toEqual([403, 403, 403, 403]);
  expect(await run(fred.login.current())).not.toBeNull();
  await (await fred.connect()).next();
});

it("changes nothing when another site opens an address of the app", async () => {
  const gabi = makeClient();
  await gabi.signIn("gabi@example.com");
  await run(gabi.api.browser.enter());
  const before = await run(gabi.api.browser.current());
  expect(before.status).toMatchObject({ _tag: "Trusted" });
  const theirs = await makeClient().authorize("intruso@example.com");

  for (const address of [
    "/api/browser",
    "/api/browser/entry",
    "/api/browsers",
    "/api/work/request",
    "/api/live",
    "/api/auth/get-session",
    "/api/auth/sign-out",
    "/api/auth/callback/google?code=any&state=any",
    // A sign-in somebody else started, to put their account here.
    theirs,
  ]) {
    // biome-ignore lint/performance/noAwaitInLoops: each may change the next.
    const answer = await gabi.follow(address);
    expect(answer.headers.getSetCookie().join(), address).not.toContain(
      "pingo-browser"
    );
  }

  expect(await run(gabi.api.browser.current())).toEqual(before);
});

it("gives a browser its credential only when the app acts", async () => {
  const hugo = makeClient();
  const given = async (path: string, init?: RequestInit) =>
    (await hugo.fetch(path, init)).headers
      .getSetCookie()
      .filter((cookie) => cookie.startsWith("__Host-pingo-browser="));
  const post = { method: "POST" };

  expect(await given("/api/browser")).toEqual([]);
  expect(await given("/api/work/request")).toEqual([]);
  expect(await given("/api/browsers/end-others", post)).toEqual([]);
  const [first = ""] = await given("/api/work/request", post);

  expect(first).toContain("SameSite=Strict");
  // From then on it is the same one, and signing out takes it away.
  expect(await given("/api/auth/sign-in/social", post)).toEqual([first]);
  await hugo.signIn("hugo@example.com");
  expect(await given("/api/browser/entry", post)).toEqual([first]);
  expect(await given("/api/browser")).toEqual([first]);
  const [dropped = ""] = await given("/api/auth/sign-out", post);
  expect(dropped).toContain("Max-Age=0");
});

it("lets a login from before the browser had a credential enter", async () => {
  const igor = makeClient();
  await igor.signIn("igor@example.com");
  igor.dropCredential();

  const asked = await igor.fetch("/api/browser");
  expect(await asked.json()).toMatchObject({ status: { _tag: "New" } });
  expect(asked.headers.getSetCookie().join()).not.toContain("pingo-browser");
  expect(await run(igor.api.browser.enter())).toMatchObject({ personal: true });
});

it("has no development identity in the deployed Worker", async () => {
  const response = await deployed.fetch(
    new Request(`${ORIGIN}/api/browser`, {
      headers: { cookie: "pingo-dev-owner=ana" },
    })
  );

  expect(response.status).toBe(401);
});

it("limits how often one address can start a sign-in", async () => {
  const start = async (address: string) =>
    (
      await makeClient().fetch("/api/auth/sign-in/social", {
        headers: { "cf-connecting-ip": address },
        method: "POST",
      })
    ).status;

  const answers: number[] = [];
  for (let attempt = 0; attempt < 21; attempt += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: the order decides which one is refused.
    answers.push(await start("198.51.100.1"));
  }

  expect(answers).toEqual([...Array.from({ length: 20 }, () => 200), 429]);
  expect(await start("198.51.100.2")).toBe(200);
});

it("lets one browser use a new login from several places at once", async () => {
  const rita = makeClient();
  await rita.signIn("rita@example.com");

  // Two windows, or a page that was reloaded before its answer arrived.
  const answers = await Promise.all(
    Array.from({ length: 6 }, () => rita.fetch("/api/browser"))
  );

  expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 200));
});
