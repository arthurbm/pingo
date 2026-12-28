import { ALLOW_PATH, SIGN_IN_PATH } from "@pingo/domain";
import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";
import { App } from "./app.ts";
import { appearance } from "./appearance/appearance.ts";
import {
  Entry,
  scannedRequest,
  screenFor,
  signInProblem,
} from "./entry/entry.ts";
import { wasLetIn } from "./entry/let-in.ts";
import { followKeyboard } from "./keyboard-inset.ts";
import { pingo } from "./mascot/pingo.ts";
import { FirstScreen } from "./notes/first-screen.ts";
import { situation } from "./notes/last-place.ts";
import { NoteStore } from "./notes/note-store.ts";
import { AppRoute, WORK_PATH } from "./routes.ts";
import { language } from "./text.ts";
import { identifyBrowser, ThisBrowser } from "./this-browser.ts";
import { followWaysOut } from "./way-out.ts";
import { WorkApp } from "./work/work-app.ts";

const root = document.querySelector("#app");
if (!root) {
  throw new Error("index.html has no #app element");
}

document.documentElement.lang = language;
followKeyboard();
followWaysOut();
appearance.follow();

const signingIn = location.pathname === SIGN_IN_PATH;
const request = scannedRequest(location);
const problem = signingIn ? signInProblem(location.search) : undefined;

const props = Effect.gen(function* () {
  const { captureId } = yield* FirstScreen;
  return { captureId, ...(yield* Router.props(AppRoute)) };
});

/** What a **Restricted Session** opens. It has nothing to come back to. */
const workApp = (browser: ThisBrowser["Service"], connected: boolean) => {
  pingo.startMotion();
  const first = Effect.map(Router.props(AppRoute), (known) => ({
    ...known,
    connected,
  }));
  return BrowserHost.mount(WorkApp, first, root).pipe(
    Layer.provide(
      BrowserRouter.layer({
        focus: false,
        restore: false,
        routes: AppRoute,
        scroll: false,
      })
    ),
    Layer.provideMerge(NoteStore.layer),
    Layer.provide(Layer.succeed(ThisBrowser, browser))
  );
};

const app = (browser: ThisBrowser["Service"]) => {
  // On a phone the editor starts it, once it takes text.
  if (!situation(0).onPhone) {
    pingo.startMotion();
  }
  return BrowserHost.mount(App, props, root).pipe(
    Layer.provide(
      Layer.unwrap(
        Effect.map(FirstScreen, ({ path }) => {
          // Before the router reads the address.
          if (path !== location.pathname) {
            // The grid is under what opens first, for the Back button too.
            const grid = AppRoute.Home.href();
            history.replaceState(null, "", grid);
            if (path !== grid) {
              history.pushState(null, "", path);
            }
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
};

const closed = (screen: ReturnType<typeof screenFor>) => {
  pingo.startMotion();
  return BrowserHost.mount(Entry, { request, screen }, root);
};

/** An address that only made sense on the way in. */
const leaveEntry = () => {
  if (signingIn || location.pathname === WORK_PATH) {
    history.replaceState(null, "", request ? `${ALLOW_PATH}/${request}` : "/");
  }
};

const identify = (connected: boolean) =>
  identifyBrowser({ signingIn }).pipe(
    Effect.map((browser) => {
      leaveEntry();
      return browser.personal ? app(browser) : workApp(browser, connected);
    }),
    Effect.catch((barrier) =>
      Effect.succeed(closed(screenFor(barrier, request)))
    )
  );

/**
 * A work computer stays on this page when a phone lets it in. The screen with
 * the QR code is there until the server says who this browser is now.
 */
const start = Effect.gen(function* () {
  let screen = yield* problem
    ? Effect.succeed(closed(problem))
    : identify(false);
  while (true) {
    screen = yield* Effect.raceFirst(
      Layer.launch(screen),
      Effect.andThen(wasLetIn, identify(true))
    );
  }
});

Effect.runFork(start);
