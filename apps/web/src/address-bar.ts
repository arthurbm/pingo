import { Layer } from "effect";
import { BrowserRouter } from "effect/ui/html";
import { AppRoute } from "./routes.ts";
import { openOnGrid } from "./steps-back.ts";
import { followWaysOut } from "./way-out.ts";

/** The router, for an app that opens at this address. */
export const addressBar = (path: string) =>
  Layer.suspend(() => {
    openOnGrid(path);
    return followWaysOut.pipe(
      Layer.provideMerge(
        BrowserRouter.layer({
          // Each pane keeps its own cursor and scroll position.
          focus: false,
          // Would copy every note into the browser's session history.
          restore: false,
          routes: AppRoute,
          scroll: false,
        })
      )
    );
  });
