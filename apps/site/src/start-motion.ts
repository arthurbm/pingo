import { MOTION_KEY, PAUSED } from "./moves.ts";
import { goBackTo, reading } from "./reading.ts";

/**
 * Brings the page to life once its text can be read, and takes life away when
 * the visitor asks: with the control of the page, or in their system. What
 * moves is a separate file, which nobody waits for.
 */
const root = document.documentElement;
const less = matchMedia("(prefers-reduced-motion: reduce)");
const switches = document.querySelectorAll<HTMLElement>("[data-motion-switch]");
const stage = document.querySelector<HTMLElement>("[data-stage]");

let stop: (() => void) | undefined;
let turn = 0;

/** What was chosen on this page. It counts even where nothing can be kept. */
let chosen: boolean | undefined;
const isPaused = () => {
  try {
    return chosen ?? localStorage.getItem(MOTION_KEY) === PAUSED;
  } catch {
    return chosen ?? false;
  }
};
const remember = (paused: boolean) => {
  chosen = paused;
  try {
    if (paused) {
      localStorage.setItem(MOTION_KEY, PAUSED);
    } else {
      localStorage.removeItem(MOTION_KEY);
    }
  } catch {
    // The page still obeys. Only the memory is lost.
  }
};

/** Changes the page and keeps what the visitor is reading where it is. */
const keepingPlace = (change: () => void) => {
  const kept = reading();
  change();
  goBackTo(kept);
};

/** The first dive is only styles, and nobody takes him over in the air. */
const landed = async () => {
  if (scrollY < innerHeight) {
    const dive = document.querySelector("[data-dive]");
    const moves = dive?.getAnimations({ subtree: true }) ?? [];
    await Promise.allSettled(moves.map(({ finished }) => finished));
  }
};

const update = async () => {
  turn += 1;
  const mine = turn;
  const moves = !(less.matches || isPaused());
  root.classList.toggle("may-move", !less.matches);
  if (!moves) {
    keepingPlace(() => {
      stop?.();
      stop = undefined;
      root.classList.remove("moves");
    });
    return;
  }
  if (!root.classList.contains("moves")) {
    keepingPlace(() => root.classList.add("moves"));
  }
  try {
    const { play } = await import("./motion/index.ts");
    await landed();
    if (mine === turn && !stop && stage) {
      stop = play(stage);
    }
  } catch (problem) {
    // Without what moves it, the still page is the whole page.
    delete root.dataset.live;
    stage?.setAttribute("hidden", "");
    root.classList.remove("moves");
    throw problem;
  }
};

for (const button of switches) {
  button.addEventListener("click", () => {
    remember(root.classList.contains("moves"));
    update();
  });
}
less.addEventListener("change", update);

const begin = () => {
  if ("requestIdleCallback" in window) {
    requestIdleCallback(update, { timeout: 600 });
  } else {
    setTimeout(update, 60);
  }
};
if (document.readyState === "complete") {
  begin();
} else {
  addEventListener("load", begin, { once: true });
}
