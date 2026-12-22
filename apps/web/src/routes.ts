import { Schema } from "effect";
import { Route } from "effect/ui";

/**
 * Every URL of the app. Build links with `AppRoute.<Name>.href()`. A new one
 * opens offline once `service-worker.ts` knows it.
 */
export const AppRoute = Route.union({
  /** Who has access to the notes. */
  Browsers: Route.make("/browsers"),
  /** The editor for a new **Note**. */
  Capture: Route.make("/"),
  EditNote: Route.make("/notes/:id/edit", { params: { id: Schema.String } }),
  /** The list. A computer shows it on every page. */
  Notes: Route.make("/notes"),
  NotFound: Route.make("/*"),
  ReadNote: Route.make("/notes/:id", { params: { id: Schema.String } }),
});
