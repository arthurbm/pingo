import { evictDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import type { LiveEvent } from "@pingo/domain";
import { LIVE_PATH, LiveFrame, LoginApi, PingoApi } from "@pingo/domain";
import type { EmulatedPerson } from "@pingo/emulated-google";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { INVITE } from "../src/invite.ts";

export const ORIGIN = "https://pingo.test";
const GOOGLE = "https://accounts.google.com";
const FIELD = /name="(?<name>[^"]+)" value="(?<value>[^"]*)"/gu;
const EXPIRED = /; max-age=0/iu;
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
 * isolation. Without one it is a new browser, which signs in through Google.
 */
export const makeClient = (owner?: string) => {
  const cookies = new Map<string, string>();
  if (owner !== undefined) {
    cookies.set("pingo-dev-owner", owner);
  }

  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, { redirect: "manual", ...init });
    request.headers.set(
      "cookie",
      Array.from(cookies, ([name, value]) => `${name}=${value}`).join("; ")
    );
    if (!request.headers.has("origin")) {
      request.headers.set("origin", ORIGIN);
    }
    if (!request.headers.has("cf-connecting-ip")) {
      request.headers.set("cf-connecting-ip", "203.0.113.7");
    }
    const response = await exports.default.fetch(request);
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";", 1)[0] ?? "";
      const name = pair.slice(0, pair.indexOf("="));
      if (EXPIRED.test(header)) {
        cookies.delete(name);
      } else {
        cookies.set(name, pair.slice(name.length + 1));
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
    headers: Record<string, string> = {}
  ): Promise<LiveConnection> => {
    const response = await fetch(`${ORIGIN}${LIVE_PATH}`, {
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

  /**
   * Signs in through the emulated Google and returns the page the browser lands
   * on. `person` changes what Google says about them.
   */
  const signIn = async (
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
    const landed = await fetch(chosen.headers.get("location") ?? "");
    return landed.headers.get("location") ?? `HTTP ${landed.status}`;
  };

  return {
    api,
    connect,
    fetch: (path: string, init?: RequestInit) =>
      fetch(`${ORIGIN}${path}`, init),
    login,
    signIn,
  };
};

/** Invites an address, as the operator's command does. */
export const invite = (email: string) =>
  env.IDENTITY.prepare(INVITE).bind(email).run();

/** Drops the owner's object from memory. Its open live connections hibernate. */
export const hibernate = (owner: string) =>
  evictDurableObject(exports.OwnerObject.getByName(owner));
