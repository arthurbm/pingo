import { expect, it } from "vitest";
import type { Place, Shape } from "#grid/arrange";
import { arrange, FRAME_LINES, group, placesIn, WIDEST } from "#grid/arrange";
import { regroup } from "#grid/regroup";

/** A text of this many columns times lines, with full lines. */
const text = (area: number): Shape => ({
  at: Array.from({ length: WIDEST + 1 }, (_, span) => {
    const lines = Math.max(1, Math.ceil(area / span));
    return { ink: Math.min(1, area / span / lines), lines, title: 0 };
  }),
});

/** One-liners, dictations and all between, always the same ones. */
const mixed = (count: number) => {
  let seed = 7;
  return Array.from({ length: count }, () => {
    seed = (seed * 16_807) % 2_147_483_647;
    const chance = seed / 2_147_483_647;
    return text(0.6 + 90 * chance ** 4);
  });
};

const cellsOf = ({ column, lines, span, top }: Place) =>
  Array.from({ length: (lines + FRAME_LINES) * span }, (_, index) =>
    [top + Math.floor(index / span), column + (index % span)].join(":")
  );

it.each([4, 7, 12, 16, 22])(
  "fills %i columns without holes, in the order of the notes",
  (columns) => {
    const places = arrange(mixed(300), columns);
    expect(places).toHaveLength(300);

    // Going by the top and then from the left is the order of the notes.
    const seen = places
      .map((place, index) => ({ ...place, index }))
      .sort((a, b) => a.top - b.top || a.column - b.column);
    expect(seen.map(({ index }) => index)).toEqual(places.map((_, i) => i));

    const cells = places.flatMap(cellsOf);
    expect(new Set(cells).size).toBe(cells.length);
    // Only what is beside the very last cards may be empty.
    const end = places.at(-1)?.top ?? 0;
    const above = cells.filter((cell) => Number.parseInt(cell, 10) < end);
    expect(above).toHaveLength(end * columns);
    for (const { column, span } of places) {
      expect(column + span).toBeLessThanOrEqual(columns);
    }
  }
);

it("gives a longer text more room and keeps a short one small", () => {
  const places = arrange([text(1), text(80), text(3), text(24), text(2)], 12);
  const room = places.map(({ lines, span }) => lines * span);
  expect(room[1]).toBeGreaterThan(room[3] ?? 0);
  expect(room[3]).toBeGreaterThan(room[0] ?? 0);
  // Alone, a line takes no more height than it needs.
  expect(arrange([text(1)], 12)).toEqual([
    { column: 0, lines: 1, span: 2, top: 0 },
  ]);
});

it("spreads long texts at the end instead of leaving room beside them", () => {
  const spans = arrange([text(60), text(60)], 12).map(({ span }) => span);
  expect(Math.min(...spans)).toBeGreaterThanOrEqual(4);
});

it("moves only the cards near one that arrives", () => {
  const shapes = mixed(200);
  const before = arrange(shapes, 12);
  const after = arrange([text(4), ...shapes], 12).slice(1);
  const moved = before.filter((place, index) => {
    const next = after[index];
    return place.column !== next?.column || place.span !== next.span;
  });
  expect(moved.length).toBeLessThan(40);
});

it.each([4, 7, 12, 16, 22])(
  "closes a gap in %i columns with the cards around it",
  (columns) => {
    const shapes = mixed(60);
    const before = { groups: group(shapes, columns, false), shapes };
    for (let index = 0; index < shapes.length; index += 1) {
      const fewer = shapes.toSpliced(index, 1);
      const groups = regroup(before, fewer, columns, false);
      const after = placesIn(groups);
      const cells = after.flatMap(cellsOf);
      expect(new Set(cells).size).toBe(cells.length);
      expect(cells).toHaveLength(
        columns * groups.reduce((sum, { height }) => sum + height, 0)
      );

      // Everyone else is at most higher or lower than before.
      const was = placesIn(before.groups).toSpliced(index, 1);
      const changed = after.filter(({ column, lines, span }, at) => {
        const old = was[at];
        return (
          column !== old?.column || span !== old.span || lines !== old.lines
        );
      });
      // Wider blocks hold more cards.
      expect(changed.length).toBeLessThan(Math.max(18, 1.5 * columns));
    }
  }
);

it("stacks the cards where there is no room for two", () => {
  expect(arrange([text(2), text(9)], 3).map(({ column }) => column)).toEqual([
    0, 0,
  ]);
  expect(arrange([], 12)).toEqual([]);
});
