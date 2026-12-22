import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";

const MOVES_MILLIS = 230;
const HIDES_MILLIS = 300;
const OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

/** Pingo hides what work may not see, and keeps the secret in his own ways. */
export const work = (crew: Crew): Act => {
  const { face, life, measure, page, part, scroll } = crew;
  const [scene] = all(page, '[data-scene="work"]');
  const [word] = scene ? all(scene, ".work-word > .word") : [];
  const [seen] = scene ? all(scene, ".seen") : [];
  const [says] = word ? all(word, "[data-secrets]") : [];
  if (!(scene && word && seen && says)) {
    return {};
  }
  const props = part("props");
  const secrets = (says.dataset.secrets ?? "").split("|");
  const hidden = all(scene, ".private");
  let turn = 0;
  let size = { height: 0, width: 0 };
  const remember = () => {
    const { height, width } = word.getBoundingClientRect();
    if (width > 0) {
      size = { height, width };
    }
  };

  /** The hidden ones go behind his back, and come out from there. */
  const pass = (isHiding: boolean) => {
    const him = crew.here()?.spot.at();
    if (!him) {
      return;
    }
    for (const [index, paper] of hidden.entries()) {
      const box = paper.getBoundingClientRect();
      const copy = document.createElement("p");
      copy.className = "paper prop";
      copy.textContent = paper.textContent;
      const { fontSize, padding } = getComputedStyle(paper);
      Object.assign(copy.style, {
        fontSize,
        height: `${paper.offsetHeight}px`,
        padding,
        width: `${paper.offsetWidth}px`,
      });
      props.append(copy);
      const x = box.left + box.width / 2 - paper.offsetWidth / 2;
      const y = box.top + box.height / 2 - paper.offsetHeight / 2 + scroll();
      const toX = him.x - paper.offsetWidth / 2;
      const toY = him.y - paper.offsetHeight / 2 - 30;
      const lift = Math.min(y, toY) - 90 - index * 30;
      const way = [
        { opacity: 1, transform: `translate(${x}px, ${y}px)` },
        {
          offset: 0.5,
          opacity: 1,
          transform: `translate(${(x + toX) / 2}px, ${lift}px) rotate(${index === 0 ? -16 : 20}deg) scale(0.62)`,
        },
        {
          opacity: 0.4,
          transform: `translate(${toX}px, ${toY}px) rotate(${index === 0 ? -40 : 48}deg) scale(0.06)`,
        },
      ];
      const moving = copy.animate(isHiding ? way : way.toReversed(), {
        delay: index * 50,
        duration: HIDES_MILLIS,
        easing: "cubic-bezier(0.5, 0, 0.3, 1)",
        fill: "both",
      });
      life.runs(moving).onfinish = () => copy.remove();
      if (!isHiding) {
        life.runs(
          paper.animate([{ opacity: 0 }, { opacity: 0 }], {
            duration: HIDES_MILLIS + index * 50,
          })
        );
      }
    }
  };

  let sliding: Animation | undefined;
  let coming: Animation | undefined;
  const change = (choice: HTMLElement) => {
    const isWork = word.getClientRects().length > 0;
    remember();
    // From where it is on the screen now, also in the middle of the last time.
    const [x = 0, y = 0] = getComputedStyle(seen)
      .translate.split(" ")
      .map((length) => Number.parseFloat(length) || 0);
    sliding?.cancel();
    coming?.cancel();
    for (const paper of hidden) {
      for (const animation of paper.getAnimations()) {
        animation.cancel();
      }
    }
    props.replaceChildren();
    measure();
    if (choice.matches(":focus-visible")) {
      // A key asks for an answer, and not for a show.
      return;
    }
    const way = isWork ? -1 : 1;
    const gap = crew.isWide()
      ? { x: x + way * size.width, y }
      : { x, y: y + way * size.height * 0.76 };
    sliding = life.runs(
      seen.animate(
        [{ translate: `${gap.x}px ${gap.y}px` }, { translate: "0px 0px" }],
        { duration: MOVES_MILLIS, easing: OUT }
      )
    );
    if (isWork) {
      coming = life.runs(
        word.animate(
          [
            { opacity: 0, translate: "-24% 0" },
            { opacity: 1, translate: "0 0" },
          ],
          { duration: MOVES_MILLIS, easing: OUT }
        )
      );
    }
    pass(isWork);
  };
  for (const choice of all(scene, 'input[name="view"]')) {
    life.on(choice, "change", () => change(choice));
  }
  life.onEnd(() => {
    props.replaceChildren();
    says.textContent = secrets[0] ?? "";
  });
  remember();

  return {
    onLand: ({ name }) => {
      if (name !== "work") {
        return;
      }
      const way = turn % 3;
      turn += 1;
      says.textContent = secrets[way] ?? "";
      if (way === 0) {
        // The finger goes to his mouth, so he looks straight ahead.
        face.lookAt(undefined);
        face.keepSecret(true);
      } else {
        face.hold(way === 1 ? "look" : "nap");
      }
    },
  };
};
