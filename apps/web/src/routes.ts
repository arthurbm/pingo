import { Schema } from "effect";
import { Route } from "effect/ui";

/**
 * Every URL of the app. Build links with `AppRoute.<Name>.href()`. A new one
 * opens offline once `service-worker.ts` knows it.
 */
export const AppRoute = Route.union({
  /** Who has access to the notes. */
  Browsers: Route.make("/browsers"),
  /** The editor for a new **Note** on a phone. A computer shows the grid. */
  Capture: Route.make("/"),
  EditNote: Route.make("/notes/:id/edit", { params: { id: Schema.String } }),
  /** Every **Note**: a list on a phone, and the grid on a computer. */
  Notes: Route.make("/notes"),
  NotFound: Route.make("/*"),
  ReadNote: Route.make("/notes/:id", { params: { id: Schema.String } }),
});
