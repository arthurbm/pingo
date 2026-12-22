import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";
import { App } from "./app.ts";
import { followKeyboard } from "./keyboard-inset.ts";
import { FirstScreen } from "./notes/first-screen.ts";
import { NoteStore } from "./notes/note-store.ts";
import { AppRoute } from "./routes.ts";
import { language } from "./text.ts";
import { identifyBrowser, ThisBrowser } from "./this-browser.ts";

const root = document.querySelector("#app");
if (!root) {
  throw new Error("index.html has no #app element");
}

document.documentElement.lang = language;
followKeyboard();

const props = Effect.gen(function* () {
  const { captureId } = yield* FirstScreen;
  return { captureId, ...(yield* Router.props(AppRoute)) };
});

BrowserHost.mount(App, props, root).pipe(
  Layer.provide(
    Layer.unwrap(
      Effect.map(FirstScreen, ({ path }) => {
        // Before the router reads the address.
        if (path !== location.pathname) {
          history.replaceState(null, "", path);
        }
        return BrowserRouter.layer({
          // Each pane keeps its own cursor and scroll position.
          focus: false,
          // Would copy every note into the browser's session history.
          restore: false,
          routes: AppRoute,
          scroll: false,
        });
      })
    )
  ),
  Layer.provide(FirstScreen.layer),
  Layer.provideMerge(NoteStore.layer),
  Layer.provide(Layer.effect(ThisBrowser, identifyBrowser)),
  Layer.launch,
  Effect.runFork
);
