import { gsap } from "gsap";
import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { cue, drop } from "../cue.ts";

/** Letters as the search of Pingo sees them, with no accents nor capitals. */
const plain = (text: string) =>
  text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();

const SECONDS_A_LETTER = 0.15;

/** Everything falls on the one idea, and three letters bring it back. */
export const pile = ({ face, height, here, page }: Crew): Act => {
  const [slips] = all(page, ".slips");
  const [found] = all(page, ".found");
  if (!(slips && found)) {
    return {};
  }
  const papers = all(slips, "li");
  const endRain = cue(
    slips,
    () =>
      papers.map((paper, index) =>
        drop(paper, {
          // What is at the bottom got there first.
          delay: (papers.length - 1 - index) * 36 + ((index * 37) % 50),
          from: height() * (0.75 + ((index * 5) % 4) * 0.07),
          turn: ((index * 7) % 5) * 5 - 10,
        })
      ),
    { start: "top 104%" }
  );

  const [typed] = all(found, "[data-typed]");
  const [mark] = all(found, "mark");
  const others = all(found, ".others li");
  if (!(typed && mark)) {
    return { stop: endRain };
  }
  const query = typed.textContent ?? "";
  const letters = [...query];
  const names = others.map((other) => plain(other.textContent ?? ""));
  const show = (count: number) => {
    const text = letters.slice(0, count).join("");
    typed.textContent = text;
    mark.style.backgroundSize = `${(count / letters.length) * 100}% 100%`;
    for (const [index, other] of others.entries()) {
      const isOut = !names[index]?.includes(plain(text));
      other.toggleAttribute("data-out", isOut);
    }
    found.toggleAttribute("data-found", count > letters.length + 2);
  };
  const clock = { letters: 0 };
  let shown = -1;
  gsap.to(clock, {
    duration: (letters.length + 4) * SECONDS_A_LETTER,
    ease: "none",
    letters: letters.length + 4,
    onUpdate: () => {
      const now = Math.floor(clock.letters);
      if (now === shown) {
        return;
      }
      const isDone = shown <= letters.length + 2 && now > letters.length + 2;
      shown = now;
      show(now);
      if (isDone && here()?.landed && here()?.spot.name === "find") {
        face.play("copied");
      }
    },
    scrollTrigger: {
      onLeaveBack: () => {
        shown = -1;
        show(0);
      },
      start: "top 66%",
      toggleActions: "play none none reset",
      trigger: found,
    },
  });
  show(0);
  return {
    stop: () => {
      endRain();
      typed.textContent = query;
      mark.removeAttribute("style");
      found.removeAttribute("data-found");
    },
  };
};
