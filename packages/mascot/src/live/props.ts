import type { Gesture } from "../gestures.ts";
import type { Tones } from "../tones.ts";
import type { Picture } from "./actor.ts";
import type { Canvas } from "./brush.ts";
import { line, oval, polygon } from "./brush.ts";
import { clamp, ease, pulse, TURN } from "./curves.ts";
import { handwriting, inkUntil } from "./handwriting.ts";

/**
 * What he holds or what floats beside him. It stays upright while he moves, and
 * takes its colors from the drop: next to a blue one, an orange plane is wrong.
 */
type PaintProp = (c: Canvas, age: number, tones: Tones) => void;

const plane: PaintProp = (c, age, tones) => {
  const rise = pulse(age % 3.7, 0.24, 1.8);
  c.translate(85 + 8 * rise, 17 - 12 * rise);
  c.rotate(-0.16 * rise);
  polygon(
    c,
    [
      [-15, -1],
      [14, -11],
      [4, 11],
      [-3, 4],
      [-7, 10],
      [-7, 3],
    ],
    tones.top
  );
  polygon(
    c,
    [
      [-15, -1],
      [14, -11],
      [-7, 3],
    ],
    tones.gleam
  );
  polygon(
    c,
    [
      [-7, 10],
      [-7, 3],
      [14, -11],
      [-3, 4],
    ],
    tones.edge
  );
};

const crossedCloud: PaintProp = (c, age, tones) => {
  c.translate(11 - 3 * pulse(age, 0.5, 2.2), 13);
  c.beginPath();
  c.moveTo(-9, 8);
  c.bezierCurveTo(-18, 8, -18, -5, -9, -5);
  c.bezierCurveTo(-5, -16, 10, -12, 10, -4);
  c.bezierCurveTo(18, -4, 18, 8, 9, 8);
  c.fillStyle = tones.gleam;
  c.fill();
  line(
    c,
    [
      [-9, -10],
      [0, -0.5],
      [9, 9],
    ],
    4,
    tones.edge
  );
};

const warning: PaintProp = (c, age, tones) => {
  const pop = pulse(age, 0.12, 0.36);
  c.translate(88, 18 - 5 * pop);
  c.rotate(0.2 + 0.16 * pop);
  line(
    c,
    [
      [0, -12],
      [0, -5],
      [0, 1],
    ],
    6,
    tones.base
  );
  oval(c, [0, 11], [3.3, 3.3], tones.base);
};

const star = (c: Canvas, x: number, y: number, size: number, color: string) => {
  c.beginPath();
  c.moveTo(x, y - size);
  c.quadraticCurveTo(x + 1, y - 1, x + size, y);
  c.quadraticCurveTo(x + 1, y + 1, x, y + size);
  c.quadraticCurveTo(x - 1, y + 1, x - size, y);
  c.quadraticCurveTo(x - 1, y - 1, x, y - size);
  c.fillStyle = color;
  c.fill();
};

const stars: PaintProp = (c, age, tones) => {
  c.globalAlpha *= clamp((age - 0.37) / 0.23) * clamp((1.8 - age) / 0.54);
  const burst = pulse(age, 0.37, 1.35);
  star(c, 9 - 5 * burst, 24 - 14 * burst, 9, tones.glint);
  star(c, 85 + 6 * burst, 20 - 14 * burst, 11, tones.glint);
  star(c, 91 + 8 * burst, 42 - 14 * burst, 6, tones.base);
};

const pencil: PaintProp = (c, age, tones) => {
  const { along, angle, back, lift, sweep, x, y } = handwriting(age);
  const { globalAlpha } = c;
  c.globalAlpha = globalAlpha * (1 - back) * 0.88;
  c.strokeStyle = tones.shine;
  c.lineWidth = 1.55;
  c.beginPath();
  for (const point of inkUntil(along)) {
    c.lineTo(...point);
  }
  c.stroke();

  c.globalAlpha = globalAlpha;
  c.translate(x, y);
  c.rotate(1.07 - 0.42 * sweep + 0.12 * angle + 0.11 * lift);
  c.fillStyle = tones.blush;
  c.beginPath();
  c.roundRect(-3.7, -35, 7.4, 9, 2);
  c.fill();
  c.fillStyle = tones.glint;
  c.fillRect(-3.7, -28, 7.4, 20);
  c.fillStyle = tones.shade;
  c.fillRect(0.2, -28, 3.5, 20);
  c.fillStyle = tones.gleam;
  c.fillRect(-3.7, -30, 7.4, 3);
  polygon(
    c,
    [
      [-3.7, -8],
      [3.7, -8],
      [0, 0],
    ],
    tones.gleam
  );
  polygon(
    c,
    [
      [-1.35, -3],
      [1.35, -3],
      [0, 0.3],
    ],
    tones.ink
  );
  // A tiny mitten closes around it.
  oval(c, [0.3, -15.4], [6.3, 5.8], tones.edge);
  oval(c, [-0.4, -15.2], [5.9, 5.25], tones.mitten);
  line(
    c,
    [
      [-4, -16.1],
      [-3.2, -18],
      [-1, -18.1],
    ],
    1.35,
    tones.glint
  );
};

/** Two Zs that rise. They come after the yawn and leave with the last breath. */
const dreams: PaintProp = (c, age, tones) => {
  const { globalAlpha } = c;
  const amount = ease((age - 0.9) / 0.6) * (1 - ease((age - 8.9) / 3.7));
  c.strokeStyle = tones.shine;
  c.lineWidth = 1.55;
  for (const offset of [0.24, 0.74]) {
    const along = (age / 3.7 + offset) % 1;
    const half = 2.7 + along * 2.5;
    c.save();
    c.translate(79 + along * 13 + 2 * Math.sin(TURN * along), 36 - 33 * along);
    c.rotate(along * 0.4 - 0.25);
    c.globalAlpha =
      globalAlpha * amount * ease(along * 5) * ease((1 - along) * 4);
    c.beginPath();
    c.moveTo(-half, -half);
    c.lineTo(half, -half);
    c.lineTo(-half, half);
    c.lineTo(half, half);
    c.stroke();
    c.restore();
  }
};

const props: Partial<Record<Gesture, PaintProp>> = {
  blocked: warning,
  done: stars,
  nap: dreams,
  waiting: crossedCloud,
  working: plane,
  writing: pencil,
};

/** Each prop fades with its gesture, where it was when he changed his mind. */
export const paintProps = (c: Canvas, { ages, mix }: Picture, tones: Tones) => {
  for (const [name, paint] of Object.entries(props)) {
    const gesture = name as Gesture;
    if (mix[gesture] > 0.01) {
      c.save();
      c.globalAlpha = mix[gesture];
      paint(c, ages[gesture], tones);
      c.restore();
    }
  }
};
