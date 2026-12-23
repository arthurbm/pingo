import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";
import { App } from "../src/app.ts";
import { Entry, screenFor } from "../src/entry/entry.ts";
import { wasLetIn } from "../src/entry/let-in.ts";
import { pingo } from "../src/mascot/pingo.ts";
import { NoteStore } from "../src/notes/note-store.ts";
import { AppRoute } from "../src/routes.ts";
import { ThisBrowser } from "../src/this-browser.ts";
import { WorkApp } from "../src/work/work-app.ts";
import type { World } from "./invented-server.ts";
import { world } from "./invented-server.ts";

/**
 * The real app in a phone or a computer that starts again each time the page
 * loads. The address says which: `computer`, or `work` for the QR code.
 */
declare global {
  interface Window {
    world: World;
  }
}
window.world = world;
const { search } = location;
const isComputer = search.includes("computer");
const isWork = search.includes("work");
history.replaceState(null, "", isWork ? "/work" : "/");

const root = document.querySelector("#app");
if (!root) {
  throw new Error("phone.html has no #app element");
}

const forget = Effect.promise(async () => {
  for (const { name } of await indexedDB.databases()) {
    if (name) {
      indexedDB.deleteDatabase(name);
    }
  }
});
const props = Effect.gen(function* () {
  return {
    captureId: crypto.randomUUID(),
    ...(yield* Router.props(AppRoute)),
  };
});

const router = BrowserRouter.layer({
  focus: false,
  restore: false,
  routes: AppRoute,
  scroll: false,
});
const browserOf = (isPersonal: boolean) =>
  Layer.succeed(ThisBrowser, {
    checkSignIn: Effect.succeed("current" as const),
    owner: crypto.randomUUID(),
    personal: isPersonal,
  });

const personal = Effect.suspend(() => {
  if (isComputer) {
    // On a phone the editor starts it.
    pingo.startMotion();
  }
  return Layer.launch(
    BrowserHost.mount(App, props, root).pipe(
      Layer.provide(router),
      Layer.provideMerge(NoteStore.layer),
      Layer.provide(browserOf(true))
    )
  );
});

/** A work computer: the QR code, and its notes once a phone answers it. */
const work = Effect.gen(function* () {
  pingo.startMotion();
  const screen = screenFor(
    { closed: { _tag: "SignedOut" }, restricted: false },
    null
  );
  yield* Effect.raceFirst(
    Layer.launch(BrowserHost.mount(Entry, { request: null, screen }, root)),
    // What asking the server takes.
    Effect.andThen(wasLetIn, Effect.sleep("150 millis"))
  );
  history.replaceState(null, "", "/");
  yield* Layer.launch(
    BrowserHost.mount(
      WorkApp,
      Effect.map(Router.props(AppRoute), (known) => ({
        ...known,
        connected: true,
      })),
      root
    ).pipe(
      Layer.provide(router),
      Layer.provideMerge(NoteStore.layer),
      Layer.provide(browserOf(false))
    )
  );
});

forget.pipe(Effect.andThen(isWork ? work : personal), Effect.runFork);
