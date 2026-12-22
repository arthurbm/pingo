import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { Whereabouts } from "./whereabouts.ts";

/** Notes where the person is now. See `Whereabouts`. */
export class Visit extends Command.Service<Visit>()("notes/Visit", {
  args: {
    id: Schema.String,
    kind: Schema.Literals(["capture", "edit", "read"]),
  },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Whereabouts,
      (whereabouts) => (place) => Effect.sync(() => whereabouts.visit(place))
    )
  );
}
