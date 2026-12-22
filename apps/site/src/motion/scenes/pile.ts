import { gsap } from "gsap";
import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";
import { cue, drop } from "../cue.ts";

/** Letters as the search of Pingo sees them, with no accents nor capitals. */
const plain = (text: string) =>
  text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();

/** For someone who stopped to look, and for someone who reads on. */
const READS_ON = 0.25;
const SECONDS_A_LETTER = { quick: 0.06, slow: 0.15 };

/** Everything falls on the one idea, and three letters bring it back. */
export const pile = (crew: Crew): Act => {
  const { face, height, here, life, page, reader } = crew;
  const [slips] = all(page, ".slips");
  const [found] = all(page, ".found");
  if (!(slips && found)) {
    return {};
  }
  const papers = all(slips, "li");
  const [word] = all(page, ".pile-word");
  cue(
    life,
    slips,
    () =>
      papers.map((paper, index) =>
        drop(paper, {
          // What is at the bottom got there first.
          delay: (papers.length - 1 - index) * 36 + ((index * 37) % 50),
          // Out of the air right over the word, and not over what it says.
          from:
            Math.min((word?.offsetHeight ?? height()) * 0.82, height() * 0.8) +
            ((index * 5) % 4) * 24,
          turn: ((index * 7) % 5) * 5 - 10,
        })
      ),
    { start: "top 104%" }
  );

  const [typed] = all(found, "[data-typed]");
  const [mark] = all(found, "mark");
  const others = all(found, ".others li");
  if (!(typed && mark)) {
    return {};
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
    duration: (letters.length + 4) * SECONDS_A_LETTER.slow,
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
      onEnter: ({ animation }) => {
        const isQuick = Math.abs(reader.speed) > height() * READS_ON;
        const { quick, slow } = SECONDS_A_LETTER;
        animation?.timeScale(isQuick ? slow / quick : 1);
      },
      onLeaveBack: () => {
        shown = -1;
        show(0);
      },
      start: "top 74%",
      toggleActions: "play none none reset",
      trigger: found,
    },
  });
  show(0);
  life.onEnd(() => {
    typed.textContent = query;
    mark.removeAttribute("style");
    found.removeAttribute("data-found");
    for (const other of others) {
      other.removeAttribute("data-out");
    }
  });
  return {};
};
