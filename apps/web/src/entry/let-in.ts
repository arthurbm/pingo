import { Effect } from "effect";
import { boxOf, flyPlane, middleOf } from "#flight";
import { curveOf, millisOf } from "#motion";
import { EntryMessage } from "./entry-message.ts";

/** What waits for a phone to let this computer in. */
const waiting = new Set<() => void>();

/** The code on its own, while the screen it was on is gone. */
let left: HTMLElement | undefined;

/** The notes are there, so nothing stays over them. */
export const clearCode = () => {
  left?.remove();
  left = undefined;
};

/**
 * Lands a plane on the QR code, which fades then. The code stays for that as a
 * picture, unless the notes come before.
 */
const landOnCode = () => {
  const code = document.querySelector('[data-plane="code"]');
  const box = boxOf("code");
  if (!(code && box)) {
    return;
  }
  const to = middleOf(box);
  const flight = flyPlane({ x: to.x + 260, y: -40 }, to, "lands");
  if (!flight) {
    return;
  }
  const picture = document.createElement("div");
  picture.append(code.cloneNode(true));
  picture.ariaHidden = "true";
  Object.assign(picture.style, {
    left: `${box.left}px`,
    pointerEvents: "none",
    position: "fixed",
    top: `${box.top}px`,
    width: `${box.width}px`,
  });
  document.body.append(picture);
  left = picture;
  flight.addEventListener("finish", () => {
    picture
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: millisOf("swap"),
        easing: curveOf("out"),
        fill: "forwards",
      })
      .addEventListener("finish", clearCode);
  });
};

/**
 * A phone let this computer in. The notes open right away, on the same page, and
 * the plane lands on whatever is there by then.
 */
export const letIn = Effect.sync(() => {
  landOnCode();
  for (const open of waiting) {
    open();
  }
  return EntryMessage.Leaving();
});

/** Ends once `letIn` has run. */
export const wasLetIn = Effect.callback<void>((resume) => {
  const open = () => resume(Effect.void);
  waiting.add(open);
  return Effect.sync(() => waiting.delete(open));
});
