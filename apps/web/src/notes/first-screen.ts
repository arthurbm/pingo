import { Clock, Context, Effect, Layer } from "effect";
import type { Opening } from "./last-place.ts";
import { openingOf, situation } from "./last-place.ts";
import { NoteStore } from "./note-store.ts";

/** What this window shows first, decided once from what the last one left. */
export class FirstScreen extends Context.Service<FirstScreen, Opening>()(
  "pingo/FirstScreen"
) {
  static readonly layer = Layer.effect(
    FirstScreen,
    Effect.gen(function* () {
      const { opened } = yield* NoteStore;
      const when = situation(yield* Clock.currentTimeMillis);
      return openingOf(opened.place, location.pathname, when);
    })
  );
}
