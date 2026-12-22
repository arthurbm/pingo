import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";

const SPRING = "cubic-bezier(0.3, 1.45, 0.45, 1)";
const OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

/** Pingo hides what work may not see, and keeps the secret in his own ways. */
export const work = (crew: Crew): Act => {
  const { face, measure, on, page, part, scroll } = crew;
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
    props.replaceChildren();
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
        delay: index * 70 + (isHiding ? 0 : 60),
        duration: 460,
        easing: "cubic-bezier(0.5, 0, 0.3, 1)",
        fill: "both",
      });
      moving.onfinish = () => copy.remove();
      if (!isHiding) {
        paper.animate([{ opacity: 0 }, { opacity: 0 }], {
          duration: 500 + index * 70,
        });
      }
    }
  };

  const change = () => {
    const isWork = word.getClientRects().length > 0;
    remember();
    const isAcross = crew.isWide();
    const gap = isAcross
      ? `${isWork ? -size.width : size.width}px 0`
      : `0 ${isWork ? -size.height * 0.76 : size.height * 0.76}px`;
    seen.animate([{ translate: gap }, { translate: "0 0" }], {
      duration: 520,
      easing: SPRING,
    });
    if (isWork) {
      word.animate(
        [
          { opacity: 0, translate: isAcross ? "-60% 0" : "-70% 0" },
          { opacity: 1, translate: "0 0" },
        ],
        { duration: 440, easing: OUT }
      );
    }
    measure();
    pass(isWork);
  };
  for (const choice of all(scene, 'input[name="view"]')) {
    on(choice, "change", change);
  }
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
    stop: () => {
      props.replaceChildren();
      says.textContent = secrets[0] ?? "";
    },
  };
};
