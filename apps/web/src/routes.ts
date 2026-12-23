import { Schema } from "effect";
import { Route } from "effect/ui";

/**
 * Every URL of the app. Build links with `AppRoute.<Name>.href()`. A new one
 * opens offline once `service-worker.ts` knows it.
 */
export const AppRoute = Route.union({
  /** Where a person types the code of a work computer. See `ALLOW_PATH`. */
  Allow: Route.make("/allow"),
  /** The request in a scanned QR code. */
  AllowRequest: Route.make("/allow/:id", { params: { id: Schema.String } }),
  /** The **Notes** that left the list. */
  Archive: Route.make("/archive"),
  /** Who has access to the notes. */
  Browsers: Route.make("/browsers"),
  /** The editor for a new **Note** on a phone. A computer shows the grid. */
  Capture: Route.make("/"),
  /** Every **Collection**, to change or delete it. */
  Collections: Route.make("/collections"),
  EditNote: Route.make("/notes/:id/edit", { params: { id: Schema.String } }),
  /** Every **Note** in a file. */
  Export: Route.make("/export"),
  /** Every **Label**, to rename or delete it. */
  Labels: Route.make("/labels"),
  /** Every **Note**: a list on a phone, and the grid on a computer. */
  Notes: Route.make("/notes"),
  NotFound: Route.make("/*"),
  ReadNote: Route.make("/notes/:id", { params: { id: Schema.String } }),
  /** Deleted **Notes**, until they are erased. */
  Trash: Route.make("/trash"),
});

/** Where a work computer shows its QR code. It has no notes, so no router. */
export const WORK_PATH = "/work";
