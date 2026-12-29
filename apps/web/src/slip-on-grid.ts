import { Effect } from "effect";
import { Command, Router } from "effect/ui";
import { slipOnGrid } from "./steps-back.ts";

/** Makes one step back close the open **Note**, whatever was open before it. */
export class SlipOnGrid extends Command.Service<SlipOnGrid>()(
  "app/SlipOnGrid",
  {}
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Router.Router,
      (router) => () =>
        Effect.sync(() => slipOnGrid(() => router.location().url))
    )
  );
}
