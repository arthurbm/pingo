/**
 * Everything that has to end together: what a layout listens to, waits for and
 * moves. Whoever begins something says so to a life, and nobody has to remember
 * how to end it. A page has one, and each layout has its own inside of it.
 */
export const makeLife = () => {
  const ends = new AbortController();
  const { signal } = ends;
  const moving = new Set<Animation>();
  const waiting = new Set<number>();
  signal.addEventListener("abort", () => {
    for (const timer of waiting) {
      clearTimeout(timer);
    }
    for (const animation of moving) {
      animation.cancel();
    }
    moving.clear();
  });

  return {
    end: () => ends.abort(),
    /** Does something in a while, unless it ends or is called off before. */
    later: (millis: number, what: () => void) => {
      if (signal.aborted) {
        return () => undefined;
      }
      const timer = window.setTimeout(() => {
        waiting.delete(timer);
        what();
      }, millis);
      waiting.add(timer);
      return () => {
        waiting.delete(timer);
        clearTimeout(timer);
      };
    },
    on: <Kind extends keyof HTMLElementEventMap>(
      target: EventTarget,
      kind: Kind,
      listen: (event: HTMLElementEventMap[Kind]) => void,
      options: AddEventListenerOptions = {}
    ) => {
      target.addEventListener(kind, listen as EventListener, {
        ...options,
        signal,
      });
    },
    /** Something else to undo, after all that moved has stopped. */
    onEnd: (what: () => void) => {
      signal.addEventListener("abort", what);
    },
    /** Lets an animation run for as long as this lasts. */
    runs: (animation: Animation) => {
      moving.add(animation);
      animation.addEventListener("finish", () => moving.delete(animation));
      animation.addEventListener("cancel", () => moving.delete(animation));
      return animation;
    },
    signal,
  };
};

export type Life = ReturnType<typeof makeLife>;
