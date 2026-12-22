import { Effect, Schema, Stream } from "effect";
import { Component, Mount } from "effect/ui";
import { moveOffset } from "./text-change.ts";

const boxAt = (text: Text, offset: number) => {
  const range = document.createRange();
  range.setStart(text, offset);
  range.setEnd(text, Math.min(offset + 1, text.length));
  return range.getBoundingClientRect();
};

/** The first character on or below the line `top`. */
const firstVisible = (text: Text, top: number) => {
  let from = 0;
  let to = text.length;
  while (from < to) {
    const middle = Math.floor((from + to) / 2);
    if (boxAt(text, middle).bottom > top) {
      to = middle;
    } else {
      from = middle + 1;
    }
  }
  return from;
};

/** Replaces the text and keeps the line at the top of the view where it is. */
const replace = (scroller: Element, text: Text, next: string) => {
  const before = text.data;
  const selection = document.getSelection();
  const selected =
    selection?.anchorNode === text && selection.focusNode === text
      ? ([selection.anchorOffset, selection.focusOffset] as const)
      : undefined;
  const reading =
    scroller.scrollTop > 0
      ? firstVisible(text, scroller.getBoundingClientRect().top)
      : undefined;
  const top = reading === undefined ? 0 : boxAt(text, reading).top;

  text.data = next;

  if (reading !== undefined) {
    scroller.scrollTop +=
      boxAt(text, moveOffset(before, next, reading)).top - top;
  }
  if (selected) {
    const [anchor, focus] = selected;
    selection?.setBaseAndExtent(
      text,
      moveOffset(before, next, anchor),
      text,
      moveOffset(before, next, focus)
    );
  }
};

/**
 * Shows a **Note**'s body exactly as written and keeps the reader's place when
 * another browser changes it. The nearest `data-scroller` must scroll it.
 */
export const ReadingText = Mount.make(
  "ReadingText",
  {
    args: {
      body: Schema.String,
      /** Selects the whole body each time it grows, for copying by hand. */
      selections: Schema.Number,
    },
  },
  (node: HTMLElement, first, changes) =>
    Effect.suspend(() => {
      const text = document.createTextNode(first.body);
      node.replaceChildren(text);
      const scroller = node.closest("[data-scroller]") ?? node;
      let selections = 0;
      return Stream.runForEach(changes, (next) =>
        Effect.sync(() => {
          if (next.body !== text.data) {
            replace(scroller, text, next.body);
          }
          if (next.selections > selections) {
            ({ selections } = next);
            // The keys to copy act where the cursor is, such as an editor.
            if (scroller instanceof HTMLElement) {
              scroller.focus({ preventScroll: true });
            }
            document.getSelection()?.selectAllChildren(node);
          }
        })
      ).pipe(Effect.as(Component.noop));
    })
);
