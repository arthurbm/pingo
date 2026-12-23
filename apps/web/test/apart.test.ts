import { expect, it } from "vitest";
import { apartFrom } from "#pins/apart";

const row = [0, 1, 2, 3].map((index) => ({
  height: 100,
  width: 200,
  x: index * 212,
  y: 0,
}));
/** Rows of a phone, with texts of one, two and three lines. */
const column = [
  { height: 60, width: 300, x: 0, y: 0 },
  { height: 80, width: 300, x: 0, y: 60 },
  { height: 100, width: 300, x: 0, y: 140 },
];
const none = { x: 0, y: 0 };

it("fills the place a pin left and opens the one it goes to", () => {
  expect(apartFrom(row, 0, 3)).toEqual([
    none,
    { x: -212, y: 0 },
    { x: -212, y: 0 },
    none,
  ]);
  expect(apartFrom(row, 3, 1)).toEqual([
    none,
    { x: 212, y: 0 },
    { x: 212, y: 0 },
    none,
  ]);
  // By the height of the one that moves, whatever theirs is.
  expect(apartFrom(column, 2, 0)).toEqual([
    { x: 0, y: 100 },
    { x: 0, y: 100 },
    none,
  ]);
  expect(apartFrom(column, 0, 2)).toEqual([none, { x: 0, y: -60 }, none]);
});

it("opens a little between two of another row, which has no room for one more", () => {
  expect(apartFrom(row, -1, 2)).toEqual([
    none,
    { x: -10, y: 0 },
    { x: 10, y: 0 },
    none,
  ]);
});

it("moves nothing while it would go back to its own place", () => {
  expect(apartFrom(row, 1, -1)).toEqual([none, none, none, none]);
});
