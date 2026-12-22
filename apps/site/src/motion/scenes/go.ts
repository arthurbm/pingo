import { gsap } from "gsap";
import type { Act, Crew } from "../act.ts";
import { all } from "../act.ts";

/** The first light comes up as the reader gets to the end. */
export const go = ({ page }: Crew): Act => {
  const [scene] = all(page, '[data-scene="go"]');
  const [dawn] = scene ? all(scene, ".dawn") : [];
  if (scene && dawn) {
    gsap.fromTo(
      dawn,
      { opacity: 0, yPercent: 46 },
      {
        ease: "none",
        opacity: 1,
        scrollTrigger: {
          end: "bottom bottom",
          scrub: 0.5,
          start: "top 75%",
          trigger: scene,
        },
        yPercent: 0,
      }
    );
  }
  return {};
};
