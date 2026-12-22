import { SIGN_IN_PATH } from "@pingo/domain";
import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";
import { App } from "./app.ts";
import { Entry, screenFor, signInProblem } from "./entry/entry.ts";
import { findEmail } from "./entry/find-email.ts";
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

const signingIn = location.pathname === SIGN_IN_PATH;
const problem = signingIn ? signInProblem(location.search) : undefined;

const props = Effect.gen(function* () {
  const { captureId } = yield* FirstScreen;
  return { captureId, ...(yield* Router.props(AppRoute)) };
});

const app = (browser: ThisBrowser["Service"]) =>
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
    Layer.provide(Layer.succeed(ThisBrowser, browser))
  );

const closed = Effect.fnUntraced(function* (
  screen: ReturnType<typeof screenFor>
) {
  const isSignedIn = screen._tag === "Activation" || screen._tag === "Approval";
  const email = isSignedIn ? yield* findEmail : null;
  return BrowserHost.mount(Entry, { email, screen }, root);
});

const start = problem
  ? closed(problem)
  : identifyBrowser({ signingIn }).pipe(
      Effect.map((browser) => {
        if (signingIn) {
          history.replaceState(null, "", "/");
        }
        return app(browser);
      }),
      Effect.catch((reason) => closed(screenFor(reason)))
    );

Layer.unwrap(start).pipe(Layer.launch, Effect.runFork);
