import { Effect, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import { idle } from "#idle";
import { Layout } from "./layout.ts";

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
