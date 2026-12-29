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
  /** The **Notes** that left the grid. */
  Archive: Route.make("/archive"),
  /** Who has access to the notes. */
  Browsers: Route.make("/browsers"),
  /** Every **Collection**, to change or delete it. */
  Collections: Route.make("/collections"),
  EditNote: Route.make("/notes/:id/edit", { params: { id: Schema.String } }),
  /** Every **Note** in a file. */
  Export: Route.make("/export"),
  /** Where the app opens: the same grid as `Notes`. */
  Home: Route.make("/"),
  /** Every **Label**, to rename or delete it. */
  Labels: Route.make("/labels"),
  /** The grid with every **Note**. */
  Notes: Route.make("/notes"),
  NotFound: Route.make("/*"),
  ReadNote: Route.make("/notes/:id", { params: { id: Schema.String } }),
  /** What is about this browser and the account. */
  Settings: Route.make("/settings"),
  /** Deleted **Notes**, until they are erased. */
  Trash: Route.make("/trash"),
});

/**
 * Opens in a new **Note**. The icon of the installed app leads here when it is
 * held. `openingOf` gives the note its own address before the router reads it.
 */
export const NEW_NOTE_PATH = "/new";

/** Where a work computer shows its QR code. It has no notes, so no router. */
export const WORK_PATH = "/work";
