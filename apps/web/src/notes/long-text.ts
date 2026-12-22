import { Effect, Schema } from "effect";
import { Command, Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { text } from "#text";
import { NoteSync } from "./note-sync.ts";
import { Whereabouts } from "./whereabouts.ts";

/*
 * The ways to the end of a long **Note**, to go on writing there. Each one
 * floats over the text it follows in the document, and only shows when there is
 * enough of it.
 */

/** Shows a control while `isWanted` says so of the element before it. */
const showWhile = (
  control: HTMLElement,
  isWanted: (scroller: Element) => boolean
) => {
  const scroller = control.previousElementSibling;
  if (!scroller) {
    return () => undefined;
  }
  const decide = () => {
    control.hidden = !isWanted(scroller);
  };
  const sizes = new ResizeObserver(decide);
  for (const part of [scroller, ...scroller.children]) {
    sizes.observe(part);
  }
  scroller.addEventListener("scroll", decide, { passive: true });
  scroller.addEventListener("input", decide);
  return () => {
    sizes.disconnect();
    scroller.removeEventListener("scroll", decide);
    scroller.removeEventListener("input", decide);
  };
};

/** Shows a control under a text of at least two screens. */
const WhileLong = Mount.make("WhileLong", {}, (control: HTMLElement) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      showWhile(
        control,
        ({ clientHeight, scrollHeight }) => scrollHeight >= 2 * clientHeight
      )
    ),
    (stop) => Effect.sync(stop)
  ).pipe(Effect.as(Component.noop))
);

/**
 * Takes the caret of a text area to the end. It shows while there is more than
 * a screen of text below.
 */
const ToEnd = Mount.make("ToEnd", {}, (control: HTMLElement) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const go = () => {
        const field = control.previousElementSibling;
        if (field instanceof HTMLTextAreaElement) {
          const { length } = field.value;
          field.setSelectionRange(length, length);
          if (!field.readOnly) {
            // Inside the click, or iOS shows no keyboard.
            field.focus({ preventScroll: true });
          }
          field.scrollTop = field.scrollHeight;
        }
      };
      const stop = showWhile(
        control,
        ({ clientHeight, scrollHeight, scrollTop }) =>
          scrollHeight - scrollTop - clientHeight > clientHeight
      );
      control.addEventListener("click", go);
      return () => {
        stop();
        control.removeEventListener("click", go);
      };
    }),
    (stop) => Effect.sync(stop)
  ).pipe(Effect.as(Component.noop))
);

const pill = <M>(h: Html.H<M>, words: string) =>
  h.button
    .attrs({ hidden: "", title: words, type: "button" })
    .class(
      "absolute right-3 bottom-3 flex h-11 items-center gap-2 rounded-full border border-line bg-control pr-4.5 pl-3.5 font-semibold text-[0.9375rem] text-fg shadow-[0_6px_20px_var(--shadow)] @max-[18rem]:px-3"
    )
    // The cursor and a phone's keyboard stay in the text.
    .on("pointerdown", () => undefined, { preventDefault: "always" })
    .children(
      Icon(h, "down"),
      // Large text on a small phone needs the room to read.
      h.span.class("@max-[18rem]:sr-only").children(words)
    );

/** For the text area right before it. */
export const goToEnd = <M>(h: Html.H<M>) =>
  pill(h, text.goToEnd).onMount(ToEnd());

/** For the text to read right before it. `clicked` runs `StartAtEnd`. */
export const continueAtEnd = <M>(h: Html.H<M>, clicked: M) =>
  pill(h, text.continueAtEnd).onMount(WhileLong()).on("click", clicked);

/** The next editor of this **Note** opens with the caret after its last word. */
export class StartAtEnd extends Command.Service<StartAtEnd>()(
  "notes/StartAtEnd",
  { args: { id: Schema.String } }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const sync = yield* NoteSync;
      const whereabouts = yield* Whereabouts;
      return ({ id }) =>
        Effect.sync(() => {
          const end = sync.get(id)?.body.length ?? 0;
          whereabouts.moveCaret(id, {
            end,
            field: "body",
            // As far as it goes.
            scroll: Number.MAX_SAFE_INTEGER,
            start: end,
          });
        });
    })
  );
}
