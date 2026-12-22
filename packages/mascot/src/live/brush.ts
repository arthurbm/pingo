import { TURN } from "./curves.ts";

export type Canvas = CanvasRenderingContext2D;
type Point = readonly [number, number];

/** A curved line with round ends, through the pull of its middle point. */
export const line = (
  c: Canvas,
  [from, middle, to]: readonly [Point, Point, Point],
  width: number,
  color: string
) => {
  c.beginPath();
  c.moveTo(...from);
  c.quadraticCurveTo(...middle, ...to);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
};

export const oval = (
  c: Canvas,
  [x, y]: Point,
  [width, height]: Point,
  color: string
) => {
  c.beginPath();
  c.ellipse(x, y, width, height, 0, 0, TURN);
  c.fillStyle = color;
  c.fill();
};

export const polygon = (
  c: Canvas,
  [first, ...rest]: readonly [Point, ...Point[]],
  color: string
) => {
  c.beginPath();
  c.moveTo(...first);
  for (const point of rest) {
    c.lineTo(...point);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
};
