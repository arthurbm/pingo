import { evictDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import type { LiveEvent } from "@pingo/domain";
import { LIVE_PATH, LiveFrame, PingoApi } from "@pingo/domain";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";

const ORIGIN = "https://pingo.test";
const decodeFrame = Schema.decodeUnknownSync(LiveFrame);

/** One open live connection, read one event at a time. */
export interface LiveConnection {
  readonly close: () => void;
  /** Resolves with the next event, in arrival order. */
  readonly next: () => Promise<LiveEvent>;
  /** Every raw frame received so far, for checking what never arrived. */
  readonly raw: readonly string[];
}

/**
 * A browser as the Worker sees it: its own cookies over HTTP and WebSocket.
 * Give two clients the same owner to test live updates, or different owners to
 * test isolation. Omit the owner for a browser that never signed in.
 */
export const makeClient = (owner?: string) => {
  const headers = new Headers({ cookie: `pingo-dev-owner=${owner ?? ""}` });

  const fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    for (const [name, value] of headers) {
      request.headers.set(name, value);
    }
    return exports.default.fetch(request);
  };

  const api = Effect.runSync(
    HttpApiClient.make(PingoApi, { baseUrl: ORIGIN }).pipe(
      Effect.provide(
        FetchHttpClient.layer.pipe(
          Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch as never))
        )
      )
    )
  );

  const connect = async (): Promise<LiveConnection> => {
    const response = await fetch(`${ORIGIN}${LIVE_PATH}`, {
      headers: { upgrade: "websocket" },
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
    socket.accept();
    return {
      close: () => socket.close(1000),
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

  return {
    api,
    connect,
    fetch: (path: string, init?: RequestInit) =>
      fetch(`${ORIGIN}${path}`, init),
  };
};

/** Drops the owner's object from memory. Its open live connections hibernate. */
export const hibernate = (owner: string) =>
  evictDurableObject(exports.OwnerObject.getByName(owner));
