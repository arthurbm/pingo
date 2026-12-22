import { SIGN_IN_PATH } from "@pingo/domain";
import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";
import { App } from "./app.ts";
import { Entry, screenFor, signInProblem } from "./entry/entry.ts";
import { AppRoute } from "./routes.ts";
import { language } from "./text.ts";
import { identifyBrowser, ThisBrowser } from "./this-browser.ts";

const root = document.querySelector("#app");
if (!root) {
  throw new Error("index.html has no #app element");
}

document.documentElement.lang = language;

const signingIn = location.pathname === SIGN_IN_PATH;
const problem = signingIn ? signInProblem(location.search) : undefined;

const app = (browser: ThisBrowser["Service"]) =>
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
    Layer.provide(Layer.succeed(ThisBrowser, browser))
  );

const closed = (screen: ReturnType<typeof screenFor>) =>
  BrowserHost.mount(Entry, { screen }, root);

const start = problem
  ? Effect.succeed(closed(problem))
  : identifyBrowser({ signingIn }).pipe(
      Effect.map((browser) => {
        if (signingIn) {
          history.replaceState(null, "", "/");
        }
        return app(browser);
      }),
      Effect.catch((reason) => Effect.succeed(closed(screenFor(reason))))
    );

Layer.unwrap(start).pipe(Layer.launch, Effect.runFork);
