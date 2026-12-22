import { Route } from "effect/ui";

/** Every URL of the app. Build links with `AppRoute.<Name>.href()`. */
export const AppRoute = Route.union({
  Home: Route.make("/"),
  NotFound: Route.make("/*"),
});
