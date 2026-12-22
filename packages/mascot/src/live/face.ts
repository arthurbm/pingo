import type { EyeMark, FrameShape } from "open-bot-avatar";
import type { Tones } from "../tones.ts";
import type { Picture } from "./actor.ts";
import type { Canvas } from "./brush.ts";
import { line, oval } from "./brush.ts";
import { ease } from "./curves.ts";
import { breath, winkAt, yawn } from "./poses.ts";

/** Face B of prototypes/pingo-motion.js, which the still SVG also draws. */
const EYE = { center: -0.9, gleam: 1.7, height: 14.2, lid: 4.35, width: 7.6 };
const CHEEK = [20.5, 8.5] as const;
const MOUTH = 0.66;

type Eye = Extract<FrameShape, { kind: "eye" }>;

/** How closed the library drew an eye while blinking. */
const closureOf = (mark: EyeMark) =>
  mark.shape === "pill"
    ? ease((0.67 - mark.height / mark.width / 2.75) / 0.54)
    : 0;

/**
 * Eyes, cheeks and mouth, painted over the body where the library puts its own
 * eyes, so they turn with him.
 */
export const paintFace = (
  c: Canvas,
  { ages, frame, mix }: Picture,
  tones: Tones
) => {
  const eyes = frame.shapes.filter(
    (shape): shape is Eye => shape.kind === "eye"
  );
  const [left, right] = eyes;
  const { facing } = frame.surface.view;
  if (!(left && right) || facing <= 0.04) {
    return;
  }
  const { blocked, nap, waiting: waits, working, writing } = mix;
  const waiting = waits + mix.look;
  const smile = mix.saved + mix.flight + mix.done;
  const { dx, dy } = frame.surface.eyes[0] ?? { dx: 0, dy: 0 };
  const wink = mix.copied * winkAt(ages.copied);
  const stretch = nap * yawn(ages.nap);
  const inhale = nap * breath(ages.nap);

  c.save();
  // The two planes coincide on a flat face. On a curved one, take the middle.
  const middle = left.matrix.map((n, i) => (n + (right.matrix[i] ?? 0)) / 2);
  c.transform(...(middle as typeof left.matrix));
  c.globalAlpha = ease((facing - 0.04) / 0.34);
  c.translate(50 + dx * 0.72, 53 + dy * 0.65 - working * 2.3);

  const paintEye = (side: -1 | 1, eye: Eye) => {
    const winks = side === 1 ? wink : 0;
    const shut = Math.max(nap, winks, closureOf(eye.mark));
    oval(
      c,
      [side * CHEEK[0], CHEEK[1] - smile * 0.8 + blocked],
      [5.2 + smile * 0.5, 2.55 + smile * 0.35],
      tones.blush
    );
    // The open eye becomes a curved lid. A wink closes one eye completely.
    const curve = Math.max(shut, smile);
    const bow = ((4.7 * shut - 5.8 * smile + 2 * stretch) * EYE.lid) / 3.25;
    const halfHeight =
      (0.5 - ease(curve * 1.45) * 0.5) *
      (EYE.height - EYE.width - 1.8 * writing - 3 * waiting);
    const halfWidth =
      (EYE.lid + 0.9 * nap + 0.55 * smile) * ease((curve - 0.2) * 1.25);
    const x = side * 13 + dx * 0.28;
    const y =
      dy * 0.35 +
      writing * 0.6 +
      EYE.center +
      1.2 * shut +
      smile -
      working * 1.3 +
      waiting;
    // The ends come together before they spread into an eyelid.
    line(
      c,
      [
        [x - halfWidth, y - bow * 0.25 - halfHeight],
        [x, y + bow * 0.75],
        [x + halfWidth, y - bow * 0.25 + halfHeight],
      ],
      EYE.width + (EYE.lid - EYE.width) * curve,
      tones.ink
    );
    if (curve < 0.55) {
      const gleam = EYE.gleam * (1 - curve / 0.55);
      oval(
        c,
        [x - 0.55, y - halfHeight + 0.35 + writing * 2.7],
        [gleam, gleam],
        tones.gleam
      );
    }
    if (blocked > 0.01) {
      const brow = y - EYE.height * 0.5 - 3;
      c.save();
      c.globalAlpha *= blocked;
      line(
        c,
        [
          [x - side * 4, brow - 2],
          [x, brow + 1],
          [x + side * 3, brow + 1],
        ],
        2.35,
        tones.ink
      );
      c.restore();
    }
  };
  paintEye(-1, left);
  paintEye(1, right);

  // Both lips start on the same smile, and part for the yawn.
  const opening = stretch + 0.16 * inhale;
  const half =
    (7.35 +
      smile * 1.15 -
      writing * 2.65 -
      nap * 3.25 -
      waiting * 2.9 -
      blocked * 1.8) *
    (MOUTH + (1 - MOUTH) * Math.max(writing, nap, blocked)) *
    (1 - 0.27 * opening);
  const y = 10.8 + nap * 0.6 + writing + blocked * 3 + 1.4 * opening;
  const curve =
    (9 - 5 * writing - 5.6 * nap - 8 * waiting - 14 * blocked - 4 * working) *
    (1 - opening) *
    Math.sqrt(MOUTH) *
    0.67;
  const rise = 5.9 * opening;
  const lip = half * (0.54 + 0.46 * opening);
  c.beginPath();
  c.moveTo(-half, y);
  c.bezierCurveTo(-lip, y + curve - rise, lip, y + curve - rise, half, y);
  c.bezierCurveTo(lip, y + curve + rise, -lip, y + curve + rise, -half, y);
  c.closePath();
  c.fillStyle = tones.ink;
  c.strokeStyle = tones.ink;
  c.lineWidth = 3.25;
  c.fill();
  c.stroke();
  c.restore();
};
