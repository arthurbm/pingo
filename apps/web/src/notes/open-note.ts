import { Effect, Schema } from "effect";
import { Command, Router } from "effect/ui";
import { AppRoute } from "#routes";

/**
 * Shows a **Note**. It takes the place of another one that is open, and writing
 * takes the place of reading. So whatever came before, one step back closes it.
 */
export class OpenNote extends Command.Service<OpenNote>()("notes/OpenNote", {
  args: { id: Schema.String, to: Schema.Literals(["edit", "read"]) },
}) {
  static readonly layer = this.toLayer(
    Effect.map(Router.Router, (router) => ({ id, to }) => {
      const params = { id };
      const route =
        to === "edit"
          ? AppRoute.EditNote({ params })
          : AppRoute.ReadNote({ params });
      return Effect.asVoid(
        location.pathname.startsWith(`${AppRoute.Notes.href()}/`)
          ? router.replace(route)
          : router.push(route)
      );
    })
  );
}
