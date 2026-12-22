import type { AvatarFrame } from "open-bot-avatar";
import type { Tones } from "../tones.ts";
import type { Picture } from "./actor.ts";
import type { Canvas } from "./brush.ts";
import { line, oval } from "./brush.ts";
import { ease } from "./curves.ts";
import { paintFace } from "./face.ts";
import { paintProps } from "./props.ts";

/** What fits in the canvas, in the units of the drawing: from -11 to 111. */
export const MARGIN = 11;
export const SIDE = 100 + 2 * MARGIN;

const outlines = new Map<string, Path2D>();
const outlineOf = ({ d, id }: AvatarFrame["paths"][number]) => {
  const known = outlines.get(id);
  if (known) {
    return known;
  }
  const path = new Path2D(d);
  outlines.set(id, path);
  return path;
};

const paintBody = (c: Canvas, frame: AvatarFrame, tones: Tones) => {
  const volume = c.createLinearGradient(0, 20, 0, 92);
  volume.addColorStop(0, tones.top);
  volume.addColorStop(0.72, tones.base);
  volume.addColorStop(1, tones.shade);
  c.fillStyle = volume;
  const paths = new Map(frame.paths.map((path) => [path.id, path]));
  for (const shape of frame.shapes) {
    const path = shape.kind === "slice" ? paths.get(shape.path) : undefined;
    if (path) {
      c.save();
      c.transform(...shape.matrix);
      c.fill(outlineOf(path), path.evenOdd ? "evenodd" : "nonzero");
      c.restore();
    }
  }
  const { facing } = frame.surface.view;
  if (facing > 0.74) {
    c.save();
    c.globalAlpha = ease((facing - 0.74) / 0.22);
    line(
      c,
      [
        [24, 43],
        [26, 39],
        [31, 35],
      ],
      3.6,
      tones.shine
    );
    c.restore();
  }
};

/** The shadow gets smaller as he leaves the ground. He stands on (50, 92). */
const paintGround = (c: Canvas, [a, b, , d, , f]: AvatarFrame["root"]) => {
  const height = 92 - (50 * b + 92 * d + f);
  const size = Math.min(
    1.09,
    Math.max(0.72, Math.hypot(a, b) - height * 0.036)
  );
  c.save();
  c.globalAlpha = 0.3 * size;
  oval(c, [50, 94], [27 * size, 3.4 * size], "#000");
  c.restore();
};

export const paint = (
  c: Canvas,
  picture: Picture,
  tones: Tones,
  { ground }: { readonly ground: boolean }
) => {
  const scale = c.canvas.width / SIDE;
  c.setTransform(scale, 0, 0, scale, scale * MARGIN, scale * MARGIN);
  c.clearRect(-MARGIN, -MARGIN, SIDE, SIDE);
  c.lineCap = "round";
  c.lineJoin = "round";
  if (ground) {
    paintGround(c, picture.frame.root);
  }
  c.save();
  c.transform(...picture.frame.root);
  paintBody(c, picture.frame, tones);
  paintFace(c, picture, tones);
  c.restore();
  paintProps(c, picture, tones);
};
