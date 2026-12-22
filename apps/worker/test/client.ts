import {
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject,
} from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import type { LiveEvent } from "@pingo/domain";
import { LIVE_PATH, LiveFrame, LoginApi, PingoApi } from "@pingo/domain";
import type { EmulatedPerson } from "@pingo/emulated-google";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { vi } from "vitest";
import { INVITE } from "../src/invite.ts";

export const ORIGIN = "https://pingo.test";
const GOOGLE = "https://accounts.google.com";
const FIELD = /name="(?<name>[^"]+)" value="(?<value>[^"]*)"/gu;
const EXPIRED = /; max-age=0/iu;
const STRICT = /; samesite=strict/iu;
const decodeFrame = Schema.decodeUnknownSync(LiveFrame);

/** One open live connection, read one event at a time. */
export interface LiveConnection {
  readonly close: () => void;
  /** Resolves with the close code once the server ends the connection. */
  readonly closed: Promise<number>;
  /** Resolves with the next event, in arrival order. */
  readonly next: () => Promise<LiveEvent>;
  /** Every raw frame received so far, for checking what never arrived. */
  readonly raw: readonly string[];
}

/**
 * A browser as the Worker sees it: its own cookies over HTTP and WebSocket.
 * With an owner it uses the development identity, already trusted. Give two
 * clients the same owner to test live updates, or different owners to test
 * isolation. Without one it is a new browser, which signs in through Google and
 * may say what it is.
 */
export const makeClient = (who?: string | { readonly userAgent: string }) => {
  const owner = typeof who === "string" ? who : undefined;
  const cookies = new Map<string, string>();
  /** Cookies the browser keeps from a request that another site started. */
  const strict = new Set<string>();
  // Its own address, because starting a sign-in is limited for each one.
  const address = `10.${crypto.getRandomValues(new Uint8Array(3)).join(".")}`;
  if (owner !== undefined) {
    cookies.set("pingo-dev-owner", owner);
  }

  const fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
    fromElsewhere = false
  ) => {
    const request = new Request(input, { redirect: "manual", ...init });
    request.headers.set(
      "cookie",
      Array.from(cookies)
        .filter(([name]) => !(fromElsewhere && strict.has(name)))
        .map(([name, value]) => `${name}=${value}`)
        .join("; ")
    );
    if (!(fromElsewhere || request.headers.has("origin"))) {
      request.headers.set("origin", ORIGIN);
    }
    if (typeof who === "object") {
      request.headers.set("user-agent", who.userAgent);
    }
    if (!request.headers.has("cf-connecting-ip")) {
      request.headers.set("cf-connecting-ip", address);
    }
    const response = await exports.default.fetch(request);
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";", 1)[0] ?? "";
      const name = pair.slice(0, pair.indexOf("="));
      if (EXPIRED.test(header)) {
        cookies.delete(name);
      } else {
        cookies.set(name, pair.slice(name.length + 1));
        if (STRICT.test(header)) {
          strict.add(name);
        }
      }
    }
    return response;
  };

  const http = FetchHttpClient.layer.pipe(
    Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch as never))
  );
  const api = Effect.runSync(
    HttpApiClient.make(PingoApi, { baseUrl: ORIGIN }).pipe(Effect.provide(http))
  );
  const { login } = Effect.runSync(
    HttpApiClient.make(LoginApi, { baseUrl: ORIGIN }).pipe(Effect.provide(http))
  );

  const connect = async (
    headers: Record<string, string> = {},
    path = LIVE_PATH
  ): Promise<LiveConnection> => {
    const response = await fetch(`${ORIGIN}${path}`, {
      headers: { upgrade: "websocket", ...headers },
    });
    const socket = response.webSocket;
    if (!socket) {
      throw new Error(`No live connection: HTTP ${response.status}`);
    }
    const raw: string[] = [];
    const unread: string[] = [];
    const waiting: ((frame: string) => void)[] = [];
    socket.addEventListener("message", ({ data }) => {
      const frame = String(data);
      raw.push(frame);
      const resolve = waiting.shift();
      if (resolve) {
        resolve(frame);
      } else {
        unread.push(frame);
      }
    });
    const closed = new Promise<number>((resolve) => {
      socket.addEventListener("close", ({ code }) => resolve(code));
    });
    socket.accept();
    return {
      close: () => socket.close(1000),
      closed,
      next: async () => {
        const frame =
          unread.shift() ??
          (await new Promise<string>((resolve) => {
            waiting.push(resolve);
          }));
        return decodeFrame(frame);
      },
      raw,
    };
  };

  /** Signs in at the emulated Google, up to the address it sends back to. */
  const authorize = async (
    email: string,
    person: Partial<EmulatedPerson> = {}
  ): Promise<string> => {
    await globalThis.fetch(`${GOOGLE}/emulated-google/people`, {
      body: JSON.stringify({ email, subject: `google-${email}`, ...person }),
      method: "POST",
    });
    const { url } = await Effect.runPromise(login.start());
    const picker = await (await globalThis.fetch(url)).text();
    const form = picker
      .split("<form")
      .find((part) => part.includes(`value="${email}"`));
    const chosen = await globalThis.fetch(
      `${GOOGLE}/o/oauth2/v2/auth/callback`,
      {
        body: new URLSearchParams(
          Array.from(form?.matchAll(FIELD) ?? [], ({ groups }) => [
            groups?.name ?? "",
            (groups?.value ?? "").replaceAll("&amp;", "&"),
          ])
        ),
        method: "POST",
        redirect: "manual",
      }
    );
    return chosen.headers.get("location") ?? "";
  };

  /**
   * Signs in through the emulated Google and returns the page the browser lands
   * on. `person` changes what Google says about them.
   */
  const signIn = async (
    email: string,
    person?: Partial<EmulatedPerson>
  ): Promise<string> => {
    const landed = await fetch(await authorize(email, person));
    return landed.headers.get("location") ?? `HTTP ${landed.status}`;
  };

  return {
    api,
    authorize,
    connect,
    fetch: (path: string, init?: RequestInit) =>
      fetch(`${ORIGIN}${path}`, init),
    /** Opens an address of the app from a link on another site. */
    follow: (target: string) => fetch(new URL(target, ORIGIN), undefined, true),
    login,
    signIn,
  };
};

const PIN = /\b\d{6}\b/u;

/** The emails this test file sends. Nothing leaves the machine. */
export const mailbox = () => {
  const send = vi.spyOn(env.EMAIL, "send");
  let read = 0;
  return {
    empty: () => {
      send.mockClear();
      read = 0;
    },
    failNext: (code: string) =>
      send.mockRejectedValueOnce(
        Object.assign(new Error("Not delivered to someone@example.com"), {
          code,
        })
      ),
    /** The next email that was not read yet, and the PIN in it. */
    next: async () => {
      const call = await vi.waitFor(() => {
        const found = send.mock.calls[read];
        if (!found) {
          throw new Error("No email arrived");
        }
        return found;
      });
      read += 1;
      const message = call[0] as {
        readonly subject: string;
        readonly text: string;
      };
      return { message, pin: PIN.exec(message.text)?.[0] ?? "" };
    },
    sent: () => send.mock.calls.length,
  };
};

/** Invites an address, as the operator's command does. */
export const invite = (email: string) =>
  env.IDENTITY.prepare(INVITE).bind(email).run();

/** Drops the owner's object from memory. Its open live connections hibernate. */
export const hibernate = (owner: string) =>
  evictDurableObject(exports.OwnerObject.getByName(owner));

/** Rings the owner's alarm. False if none was set. */
export const ring = (owner: string) =>
  runDurableObjectAlarm(exports.OwnerObject.getByName(owner));

/** Takes an owner's database back to migration 3, to apply the later ones. */
export const rewind = async (owner: string) => {
  await runInDurableObject(exports.OwnerObject.getByName(owner), (_, state) => {
    for (const statement of [
      "DROP TABLE holds",
      "DROP TABLE collections",
      "DROP TABLE grants",
      "ALTER TABLE notes DROP COLUMN collection_id",
      "DROP TABLE access_requests",
      "DROP TABLE ended_browsers",
      "ALTER TABLE activation DROP COLUMN recovery_tries",
      "ALTER TABLE activation DROP COLUMN recovery_tries_since",
      "ALTER TABLE trusted_browsers DROP COLUMN name",
      "ALTER TABLE trusted_browsers DROP COLUMN system",
      "ALTER TABLE trusted_browsers DROP COLUMN last_used_at",
      "DELETE FROM effect_sql_migrations WHERE migration_id > 3",
    ]) {
      state.storage.sql.exec(statement);
    }
  });
  await hibernate(owner);
};
