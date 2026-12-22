import { WAITING_PATH } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Mount } from "effect/ui";
import { askServer } from "#this-browser";
import { EntryMessage } from "./entry-message.ts";

const FIRST_PAUSE_MILLIS = 1000;
const LONGEST_PAUSE_MILLIS = 30_000;

/** Resolves when the server says that something changed, or is gone. */
const untilChanged = Effect.callback<void>((resume) => {
  const url = new URL(WAITING_PATH, location.origin.replace("http", "ws"));
  const socket = new WebSocket(url);
  const changed = () => resume(Effect.void);
  socket.addEventListener("message", changed, { once: true });
  socket.addEventListener("close", changed, { once: true });
  return Effect.sync(() => socket.close());
});

/** A phone drops connections in the background, so coming back asks at once. */
const untilBack = Effect.callback<void>((resume) => {
  const listening = new AbortController();
  const { signal } = listening;
  const back = () => {
    if (document.visibilityState === "visible") {
      resume(Effect.void);
    }
  };
  document.addEventListener("visibilitychange", back, { signal });
  window.addEventListener("online", back, { signal });
  return Effect.sync(() => listening.abort());
});

/** Whether the request with this number still waits, as far as anyone knows. */
const isWaiting = (number: string) =>
  askServer.pipe(
    Effect.match({
      onFailure: (reason) => reason === "Unreachable",
      onSuccess: ({ status }) =>
        status._tag === "AwaitingApproval" && status.number === number,
    })
  );

/**
 * Waits for a trusted browser to decide about the request on screen, or for it
 * to expire. The connection says nothing, so the answer always comes from the
 * same place as when the page opens.
 */
export const AwaitDecision = Mount.make(
  "AwaitDecision",
  { args: { number: Schema.String } },
  (_: HTMLElement, { number }) =>
    Effect.gen(function* () {
      let pause = FIRST_PAUSE_MILLIS;
      while (true) {
        yield* Effect.raceFirst(untilChanged, untilBack);
        if (!(yield* isWaiting(number))) {
          return EntryMessage.Decided();
        }
        yield* Effect.raceFirst(Effect.sleep(pause), untilBack);
        pause = Math.min(pause * 2, LONGEST_PAUSE_MILLIS);
      }
    })
);
