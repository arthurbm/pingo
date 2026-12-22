import { Effect, Schema, Stream } from "effect";
import { Component, Mount } from "effect/ui";
import type { Block, Piece } from "./reading-blocks.ts";
import { blocksOf, piecesOf } from "./reading-blocks.ts";
import { moveOffset } from "./text-change.ts";

/** With more blocks than this, those out of sight are not laid out. */
const FEW = 3;
/** How wide a letter is on average, in the size of its text. */
const LETTER = 0.47;
const CODE_LETTER = 0.6;

const CODE = "bg-tint font-mono text-[0.9em] text-fg";

const elementOf = ({ href, kind, text }: Piece) => {
  if (kind === "plain") {
    return document.createTextNode(text);
  }
  if (kind === "code") {
    const code = document.createElement("code");
    code.className = `${CODE} rounded-md px-1 py-0.5`;
    code.textContent = text;
    return code;
  }
  const link = document.createElement("a");
  link.href = href ?? "";
  link.rel = "noopener noreferrer";
  link.referrerPolicy = "no-referrer";
  link.target = "_blank";
  // So that a mouse can start to select in it.
  link.draggable = false;
  link.className =
    "rounded-sm text-accent underline decoration-1 underline-offset-4";
  link.textContent = text;
  return link;
};

const softly = (text: string) => {
  const part = document.createElement("span");
  part.className = "text-soft";
  part.textContent = text;
  return part;
};

/** Fenced code, with its fences less strong than what is between them. */
const codeOf = ({ first, last, text }: Block) => {
  const start = first ? text.indexOf("\n") + 1 : 0;
  const end = last ? text.trimEnd().lastIndexOf("\n") + 1 : text.length;
  return [
    softly(text.slice(0, start)),
    text.slice(start, Math.max(start, end)),
    softly(text.slice(Math.max(start, end))),
  ];
};

/** Tells links and code apart. Until then the block is only its text. */
const format = (node: HTMLElement, block: Block) => {
  const parts = block.code
    ? codeOf(block)
    : piecesOf(block.text, block.cut).map(elementOf);
  if (parts.length > 1 || parts.some((part) => part instanceof HTMLElement)) {
    node.replaceChildren(...parts);
  }
};

/** Roughly how many lines a block takes, for the ones not laid out yet. */
const linesIn = ({ code, text }: Block, emsWide: number) => {
  const letters = emsWide / (code ? CODE_LETTER : LETTER);
  let lines = 0;
  for (const line of text.split("\n")) {
    lines += Math.max(1, Math.ceil(line.length / letters));
  }
  return lines - (text.endsWith("\n") ? 1 : 0);
};

const sameBlock = (a: Block, b: Block | undefined) =>
  a.text === b?.text &&
  a.code === b.code &&
  a.cut === b.cut &&
  a.first === b.first &&
  a.last === b.last;

/** How many blocks at the start are the same. */
const sameStart = (a: readonly Block[], b: readonly Block[]) => {
  const changed = a.findIndex((block, index) => !sameBlock(block, b[index]));
  return changed < 0 ? a.length : changed;
};

/**
 * One block, for now only with its text. `emsWide` is the width of the text if
 * the browser may leave the block out while it is out of sight.
 */
const nodeOf = (block: Block, emsWide: number | undefined) => {
  const node = document.createElement("div");
  node.textContent = block.text;
  if (block.code) {
    node.className = [
      CODE,
      "px-3",
      block.first ? "rounded-t-xl pt-2" : "",
      block.last ? "rounded-b-xl pb-2" : "",
    ].join(" ");
  }
  if (emsWide !== undefined) {
    node.style.contentVisibility = "auto";
    node.style.containIntrinsicBlockSize = `auto ${linesIn(block, emsWide)}lh`;
  }
  return node;
};

/** What is on screen, and the way between it and the text as written. */
const makeText = (root: HTMLElement, scroller: Element) => {
  let body = "";
  let blocks: readonly Block[] = [];
  const pending = new Map<Element, Block>();

  /** The character at this position, wherever it is drawn. */
  const pointAt = (offset: number): readonly [Node, number] => {
    let left = offset;
    let index = 0;
    for (; index < blocks.length - 1; index += 1) {
      const { length } = blocks[index]?.text ?? "";
      if (left < length) {
        break;
      }
      left -= length;
    }
    const block = root.childNodes[index] ?? root;
    const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let text = texts.nextNode();
    while (text) {
      const { length } = text.textContent ?? "";
      const next = left >= length ? texts.nextNode() : null;
      if (!next) {
        return [text, Math.min(left, length)];
      }
      left -= length;
      text = next;
    }
    return [block, 0];
  };

  const offsetOf = (node: Node | null, offset: number) => {
    if (!(node && root.contains(node))) {
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(root);
    range.setEnd(node, offset);
    return range.toString().length;
  };

  /** What is selected, if all of it is in this text. */
  const selected = () => {
    const selection = document.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return;
    }
    const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
    const anchor = offsetOf(anchorNode, anchorOffset);
    const focus = offsetOf(focusNode, focusOffset);
    return anchor === undefined || focus === undefined
      ? undefined
      : { anchor, focus };
  };

  /** Changes what is drawn and leaves the same characters selected. */
  const keepSelected = (
    change: () => void,
    moved = (offset: number) => offset
  ) => {
    const before = selected();
    change();
    if (before) {
      const wanted = {
        anchor: moved(before.anchor),
        focus: moved(before.focus),
      };
      const now = selected();
      if (now?.anchor === wanted.anchor && now.focus === wanted.focus) {
        // Whoever is selecting right now goes on without a jolt.
        return;
      }
      const [anchor, anchorOffset] = pointAt(wanted.anchor);
      const [focus, focusOffset] = pointAt(wanted.focus);
      document
        .getSelection()
        ?.setBaseAndExtent(anchor, anchorOffset, focus, focusOffset);
    }
  };

  const boxAt = (offset: number) => {
    const range = document.createRange();
    range.setStart(...pointAt(offset));
    range.setEnd(...pointAt(Math.min(offset + 1, body.length)));
    return range.getBoundingClientRect();
  };

  /** The first of `count` whose bottom is below `top`. */
  const firstBelow = (
    count: number,
    top: number,
    bottomOf: (index: number) => number
  ) => {
    let from = 0;
    let to = count;
    while (from < to) {
      const middle = Math.floor((from + to) / 2);
      if (bottomOf(middle) > top) {
        to = middle;
      } else {
        from = middle + 1;
      }
    }
    return from;
  };

  /** The first character on or below the line `top`. */
  const firstVisible = (top: number) => {
    const index = firstBelow(
      blocks.length,
      top,
      (block) => root.children[block]?.getBoundingClientRect().bottom ?? 0
    );
    let start = 0;
    for (const { text } of blocks.slice(0, index)) {
      start += text.length;
    }
    const { length } = blocks[index]?.text ?? "";
    return (
      start + firstBelow(length, top, (offset) => boxAt(start + offset).bottom)
    );
  };

  const formatNear = new IntersectionObserver(
    (entries) => {
      const near = entries.filter(({ isIntersecting }) => isIntersecting);
      if (near.length === 0) {
        return;
      }
      keepSelected(() => {
        for (const { target } of near) {
          const block = pending.get(target);
          if (block) {
            format(target as HTMLElement, block);
          }
          pending.delete(target);
          formatNear.unobserve(target);
        }
      });
    },
    // Before it is in sight, so that nothing changes there.
    { root: scroller, rootMargin: "100% 0px" }
  );

  const draw = (next: readonly Block[]) => {
    const same = sameStart(blocks, next);
    for (const node of [...root.children].slice(same)) {
      pending.delete(node);
      formatNear.unobserve(node);
      node.remove();
    }
    const emsWide =
      next.length > FEW
        ? Math.max(
            1,
            root.clientWidth /
              Number.parseFloat(getComputedStyle(root).fontSize)
          )
        : undefined;
    const drawn = document.createDocumentFragment();
    for (const [index, block] of next.slice(same).entries()) {
      const node = nodeOf(block, emsWide);
      if (same + index < FEW) {
        format(node, block);
      } else {
        pending.set(node, block);
        formatNear.observe(node);
      }
      drawn.append(node);
    }
    root.append(drawn);
    blocks = next;
  };

  /** Shows this text, and keeps the line at the top of the view where it is. */
  const show = (next: string) => {
    if (next === body && blocks.length > 0) {
      return;
    }
    const before = body;
    const reading =
      scroller.scrollTop > 0
        ? firstVisible(scroller.getBoundingClientRect().top)
        : undefined;
    const top = reading === undefined ? 0 : boxAt(reading).top;
    const moved = (offset: number) => moveOffset(before, next, offset);
    keepSelected(() => {
      draw(blocksOf(next));
      body = next;
    }, moved);
    if (reading !== undefined) {
      scroller.scrollTop += boxAt(moved(reading)).top - top;
    }
  };

  /**
   * Copies what is selected as it was written. What the browser makes of it has
   * the look of the links and code too, and is not always the same text.
   */
  const onCopy = (event: ClipboardEvent) => {
    const part = document.activeElement?.matches("input, textarea")
      ? undefined
      : selected();
    if (part && part.anchor !== part.focus && event.clipboardData) {
      const { anchor, focus } = part;
      event.clipboardData.setData(
        "text/plain",
        body.slice(Math.min(anchor, focus), Math.max(anchor, focus))
      );
      event.preventDefault();
    }
  };
  document.addEventListener("copy", onCopy);

  return {
    close: () => {
      document.removeEventListener("copy", onCopy);
      formatNear.disconnect();
    },
    show,
  };
};

/**
 * Shows a **Note**'s body exactly as written, with its links and code told
 * apart, and keeps the reader's place when another browser changes it. The
 * nearest `data-scroller` must scroll it.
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
    Effect.gen(function* () {
      const scroller = node.closest("[data-scroller]") ?? node;
      const text = yield* Effect.acquireRelease(
        Effect.sync(() => makeText(node, scroller)),
        ({ close }) => Effect.sync(close)
      );
      text.show(first.body);
      let selections = 0;
      yield* Stream.runForEach(changes, (next) =>
        Effect.sync(() => {
          text.show(next.body);
          if (next.selections > selections) {
            ({ selections } = next);
            // The keys to copy act where the cursor is, such as an editor.
            if (scroller instanceof HTMLElement) {
              scroller.focus({ preventScroll: true });
            }
            document.getSelection()?.selectAllChildren(node);
          }
        })
      );
      return Component.noop;
    })
);
