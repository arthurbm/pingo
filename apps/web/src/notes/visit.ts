import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { pingo } from "#mascot/pingo";
import { Whereabouts } from "./whereabouts.ts";

/** Notes where the person is now. See `Whereabouts`. */
export class Visit extends Command.Service<Visit>()("notes/Visit", {
  args: {
    id: Schema.String,
    kind: Schema.Literals(["capture", "edit", "read"]),
  },
}) {
  static readonly layer = this.toLayer(
    Effect.map(Whereabouts, (whereabouts) => {
      let open: string | undefined;
      return (place) =>
        Effect.sync(() => {
          whereabouts.visit(place);
          // The grid has the ID of the next note, which may be the one it shows.
          const now = `${place.kind} ${place.id}`;
          if (now !== open) {
            open = now;
            pingo.opened();
          }
        });
    })
  );
}
