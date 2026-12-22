import { Effect, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import { Layout } from "./layout.ts";

/** The time between one page and the next where nobody says when it is idle. */
const PAUSE_MILLIS = 30;

/** Waits for a moment when the browser has nothing else to do. */
const idle = Effect.callback<void>((resume) => {
  const go = () => resume(Effect.void);
  if (!("requestIdleCallback" in window)) {
    const timer = setTimeout(go, PAUSE_MILLIS);
    return Effect.sync(() => clearTimeout(timer));
  }
  const request = requestIdleCallback(go);
  return Effect.sync(() => cancelIdleCallback(request));
});

/**
 * Arranges what is far below, a little at a time, and reports once the height
 * of everything is known.
 */
export const ArrangeRest = Mount.makeStream(
  "ArrangeRest",
  {
    args: {
      complete: Schema.Boolean,
      layout: Schema.instanceOf(Layout),
    },
  },
  (_, __, changes) =>
    changes.pipe(
      Stream.switchMap(({ complete, layout }) =>
        complete
          ? Stream.empty
          : Stream.fromEffect(
              Effect.gen(function* () {
                do {
                  yield* idle;
                } while (layout.more());
              })
            )
      )
    )
);
