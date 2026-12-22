import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";
import { App } from "./app.ts";
import { AppRoute } from "./routes.ts";
import { language } from "./text.ts";

const root = document.querySelector("#app");
if (!root) {
  throw new Error("index.html has no #app element");
}

document.documentElement.lang = language;

BrowserHost.mount(App, Router.props(AppRoute), root).pipe(
  Layer.provide(
    BrowserRouter.layer({
      // Each pane keeps its own cursor and scroll position.
      focus: false,
      // Would copy every note into the browser's session history.
      restore: false,
      routes: AppRoute,
      scroll: false,
    })
  ),
  Layer.launch,
  Effect.runFork
);
