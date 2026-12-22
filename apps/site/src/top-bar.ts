/**
 * The header of the page comes back as soon as somebody scrolls up, and leaves
 * the text alone while they read on. So what stops the motion is always near.
 * Without a script it only stands at the top.
 */
const bar = document.querySelector<HTMLElement>("[data-bar]");
/** A finger that rests on the screen moves less than this, in pixels. */
const SLACK = 12;

let last = scrollY;
/** How far it went in the direction it goes now. Up is less than zero. */
let gone = 0;

const show = (state: "" | "away" | "here") => {
  if (bar && bar.dataset.bar !== state) {
    bar.dataset.bar = state;
  }
};

const follow = () => {
  const now = Math.max(0, scrollY);
  const moved = now - last;
  last = now;
  gone = Math.sign(moved) === Math.sign(gone) ? gone + moved : moved;
  if (now === 0) {
    show("");
  } else if (gone < -SLACK) {
    show("here");
  } else if (bar?.dataset.bar === "") {
    // At the top it scrolls away with the page, and only then it can come back.
    if (now > bar.offsetHeight) {
      show("away");
    }
  } else if (gone > SLACK) {
    show("away");
  }
};
addEventListener("scroll", follow, { passive: true });
follow();

/** The page moved something, and nobody scrolled. */
export const stayPut = () => {
  last = Math.max(0, scrollY);
  gone = 0;
};
