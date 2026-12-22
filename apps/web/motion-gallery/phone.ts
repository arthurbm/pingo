import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";
import { App } from "../src/app.ts";
import { NoteStore } from "../src/notes/note-store.ts";
import { AppRoute } from "../src/routes.ts";
import { ThisBrowser } from "../src/this-browser.ts";
import type { World } from "./invented-server.ts";
import { world } from "./invented-server.ts";

/** The real app in a phone that starts again each time the page loads. */
declare global {
  interface Window {
    world: World;
  }
}
window.world = world;
history.replaceState(null, "", "/");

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

const phone = BrowserHost.mount(App, props, root).pipe(
  Layer.provide(
    BrowserRouter.layer({
      focus: false,
      restore: false,
      routes: AppRoute,
      scroll: false,
    })
  ),
  Layer.provideMerge(NoteStore.layer),
  Layer.provide(
    Layer.succeed(ThisBrowser, {
      checkSignIn: Effect.succeed("current" as const),
      owner: crypto.randomUUID(),
      personal: true,
    })
  )
);

forget.pipe(Effect.andThen(Layer.launch(phone)), Effect.runFork);
