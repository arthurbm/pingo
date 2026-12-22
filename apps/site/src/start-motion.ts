import { MOTION_KEY, PAUSED } from "./moves.ts";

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

const isPaused = () => {
  try {
    return localStorage.getItem(MOTION_KEY) === PAUSED;
  } catch {
    return pausedHere;
  }
};
/** Where nothing can be kept, a pause lasts as long as the page. */
let pausedHere = false;
const remember = (paused: boolean) => {
  pausedHere = paused;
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

/** Changes the layout and keeps what the visitor is reading where it is. */
const keepingPlace = (change: () => void) => {
  const line = innerHeight * 0.4;
  const parts = document.querySelectorAll(
    "main h1, main h2, main h3, main p, main form, main dl > div"
  );
  const [nearest] = [...parts]
    .filter((node) => node.getClientRects().length > 0)
    .filter((node) => !node.closest("[data-echo], [data-stage]"))
    .map((node) => {
      const box = node.getBoundingClientRect();
      const isAcross = box.top <= line && box.bottom >= line;
      const distance = isAcross
        ? 0
        : Math.min(Math.abs(box.top - line), Math.abs(box.bottom - line));
      return { distance, node, top: box.top };
    })
    .sort((one, other) => one.distance - other.distance);
  change();
  if (nearest && scrollY > 0) {
    scrollBy({
      behavior: "instant",
      top: nearest.node.getBoundingClientRect().top - nearest.top,
    });
  }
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
  for (const button of switches) {
    button.hidden = less.matches;
  }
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
for (const button of switches) {
  button.hidden = less.matches;
}
if (document.readyState === "complete") {
  begin();
} else {
  addEventListener("load", begin, { once: true });
}
