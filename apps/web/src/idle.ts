import { Effect } from "effect";

/** The time between one part and the next where nobody says when it is idle. */
const PAUSE_MILLIS = 30;

/** Waits for a moment when the browser has nothing else to do. */
export const idle = Effect.callback<void>((resume) => {
  const go = () => resume(Effect.void);
  if (!("requestIdleCallback" in window)) {
    const timer = setTimeout(go, PAUSE_MILLIS);
    return Effect.sync(() => clearTimeout(timer));
  }
  const request = requestIdleCallback(go);
  return Effect.sync(() => cancelIdleCallback(request));
});
