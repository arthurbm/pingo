import { Effect, Schema } from "effect";
import { Command, Router } from "effect/ui";
import { AppRoute } from "#routes";
import { isGrid } from "#steps-back";

/**
 * Shows a **Note**. It takes the place of whatever is open over the grid, and
 * writing takes the place of reading. So one step back closes it. Only the
 * archive and **Trash** stay under a **Note**, unless it is a new one.
 */
export class OpenNote extends Command.Service<OpenNote>()("notes/OpenNote", {
  args: { id: Schema.String, to: Schema.Literals(["edit", "new", "read"]) },
}) {
  static readonly layer = this.toLayer(
    Effect.map(Router.Router, (router) => ({ id, to }) => {
      const params = { id };
      const route =
        to === "read"
          ? AppRoute.ReadNote({ params })
          : AppRoute.EditNote({ params });
      const path = location.pathname;
      const onList =
        path === AppRoute.Archive.href() || path === AppRoute.Trash.href();
      return Effect.asVoid(
        isGrid(path) || (onList && to !== "new")
          ? router.push(route)
          : router.replace(route)
      );
    })
  );
}
