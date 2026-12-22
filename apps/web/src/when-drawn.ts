import { Effect } from "effect";

const nextFrame = Effect.callback<void>((resume) => {
  const frame = requestAnimationFrame(() => resume(Effect.void));
  return Effect.sync(() => cancelAnimationFrame(frame));
});

/**
 * Acts on an element that is drawn a few frames after what asked for it. Gives
 * up in silence if it takes a second.
 */
export const whenDrawn = (
  selector: string,
  act: (element: HTMLElement) => void
) =>
  Effect.gen(function* () {
    let element: HTMLElement | null = null;
    while (!element || element.closest("[inert]")) {
      yield* nextFrame;
      element = document.querySelector(selector);
    }
    act(element);
  }).pipe(Effect.timeoutOption("1 second"));
