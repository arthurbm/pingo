import { Effect, Schema } from "effect";
import { Component, Mount } from "effect/ui";
import { Html } from "effect/ui/html";
import { Focus } from "./focus/focus.ts";
import { NoteSync } from "./notes/note-sync.ts";
import { newVersion } from "./offline-shell.ts";
import { Toast } from "./toast.ts";

/** Nobody touched the page for this long, so nobody is about to. */
const STILL_MILLIS = 3000;
const LOOK_AGAIN = "1 second";

const TOUCHES = ["keydown", "pointerdown", "scroll", "touchmove", "wheel"];

/** Whether a menu or a dialog is open. Some stay in the page while closed. */
const isAsking = () =>
  Array.from(
    document.querySelectorAll("[role=menu], [role=dialog], [role=alertdialog]")
  ).some((asking) => asking.checkVisibility());

/** Whoever scrolled down reads. Once the app is out of sight, nobody does. */
const isAtTheTop = () =>
  document.visibilityState === "hidden" ||
  (document.querySelector("[data-grid]")?.scrollTop ?? 0) === 0;

/**
 * Opens the version that the service worker already keeps, which takes a moment
 * and shows the same grid. It lives only while the grid is all there is, so it
 * never takes a text, a caret or an undo from anybody. See ADR 0007.
 */
const OpenWhenStill = Mount.make("OpenNewVersion", {}, () =>
  Effect.gen(function* () {
    const { keepAll } = yield* NoteSync;
    let touched = performance.now();
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        const listening = new AbortController();
        const { signal } = listening;
        const onTouch = () => {
          touched = performance.now();
        };
        for (const touch of TOUCHES) {
          addEventListener(touch, onTouch, {
            capture: true,
            passive: true,
            signal,
          });
        }
        return listening;
      }),
      (listening) => Effect.sync(() => listening.abort())
    );
    const isStill = () =>
      performance.now() - touched >= STILL_MILLIS &&
      isAtTheTop() &&
      !isAsking();
    yield* newVersion.pipe(
      Effect.andThen(
        Effect.gen(function* () {
          // Keeping takes a moment, in which somebody may come back.
          while (!(isStill() && (yield* keepAll) && isStill())) {
            yield* Effect.sleep(LOOK_AGAIN);
          }
          location.reload();
        })
      ),
      Effect.forkScoped
    );
    return Component.noop;
  })
);

/** Goes to the new version of the app as soon as nobody would notice. */
export const NewVersion = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "NewVersion",
  props: Schema.Struct({
    /** Whether only the grid is on screen. */
    quiet: Schema.Boolean,
  }),
  reads: { focus: Focus, toast: Toast },
}).make({
  init: () => null,
  update: {},
  view: (h) => {
    const { focus, toast } = h.reads;
    return h.span
      .attr("hidden", "")
      .children(
        h.props.quiet &&
          focus === null &&
          toast.words === null &&
          h.span.onMount(OpenWhenStill())
      );
  },
});
