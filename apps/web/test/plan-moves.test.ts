import { expect, it } from "vitest";
import type { Drawn, Place, View } from "#moves/plan-moves";
import { planMoves as plan } from "#moves/plan-moves";

const ALL = { focus: null };

/** A column of cards, each 100 tall, on a screen that shows six of them. */
const column = (
  order: readonly string[],
  {
    archived = [],
    copies = {},
    from = 0,
    page = [ALL],
    pins = [],
    to = order.length,
  }: {
    /** Not in the list, and this browser still has them. */
    readonly archived?: readonly string[];
    readonly copies?: Readonly<Record<string, string>>;
    /** The first and the last one in the document. */
    readonly from?: number;
    readonly to?: number;
    readonly page?: readonly unknown[];
    readonly pins?: readonly string[];
  } = {}
): Drawn => ({
  copyOf: (id) => copies[id] ?? null,
  knows: (id) => order.includes(id) || archived.includes(id),
  order,
  page,
  pins,
  places: new Map(
    order
      .map((id, index): [string, Place] => [
        id,
        { height: 100, width: 300, x: 0, y: index * 100 },
      ])
      .slice(from, to)
  ),
});

const planMoves = (before: Drawn, after: Drawn, scroll = 0) => {
  const view: View = { bottom: scroll + 600, top: scroll };
  return plan(before, after, view);
};

const still = { leaves: [], moves: [] };

it("lets a new note land, and its neighbours make room from where they were", () => {
  expect(planMoves(column(["a", "b"]), column(["new", "a", "b"]))).toEqual({
    leaves: [],
    moves: [
      { _tag: "Lands", id: "new" },
      { _tag: "Goes", id: "a", leads: false, x: 0, y: -100 },
      { _tag: "Goes", id: "b", leads: false, x: 0, y: -100 },
    ],
  });
});

const ids = (count: number) =>
  Array.from({ length: count }, (_, index) => `${index}`);

it("moves nothing when only what is looked at changes", () => {
  const all = ids(40);
  // Scrolling puts other cards in the document.
  expect(
    planMoves(column(all, { to: 12 }), column(all, { from: 6, to: 24 }), 1200)
  ).toEqual(still);
  // Another width or another filter is another page.
  expect(
    planMoves(column(["a", "b"]), column(["b"], { archived: ["a"], page: [1] }))
  ).toEqual(still);
});

it("shows at once the first notes, and many that come together", () => {
  expect(planMoves(column([]), column(["a", "b"]))).toEqual(still);
  expect(planMoves(column(["a"]), column(["w", "x", "y", "z", "a"]))).toEqual(
    still
  );
});

it("moves only what shows, before or after", () => {
  const { moves } = planMoves(
    column(ids(20)),
    column(["new", ...ids(20)]),
    500
  );
  // The one that lands is out of sight, and so are the last ones.
  expect(moves.map(({ id }) => id)).toEqual([
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "10",
  ]);
});

it("lets a card that was put away fade while the gap closes, and undo returns it", () => {
  const all = column(["a", "b", "c"]);
  const without = column(["a", "c"], { archived: ["b"] });
  expect(planMoves(all, without)).toEqual({
    leaves: [{ id: "b", toward: 0 }],
    moves: [{ _tag: "Goes", id: "c", leads: false, x: 0, y: 100 }],
  });
  expect(planMoves(without, all)).toEqual({
    leaves: [],
    moves: [
      { _tag: "Returns", id: "b" },
      { _tag: "Goes", id: "c", leads: false, x: 0, y: -100 },
    ],
  });
});

it("animates nothing when a note is out of reach, not even what stays", () => {
  // It left work, the access ended, or it was erased.
  expect(planMoves(column(["a", "b", "c"]), column(["a", "c"]))).toEqual(still);
  expect(
    planMoves(
      column(["a", "b", "c", "d"]),
      column(["a", "d"], { archived: ["b"] })
    )
  ).toEqual(still);
});

it("sends a pinned card ahead of the others to its place", () => {
  const { moves } = planMoves(
    column(["a", "b", "c"]),
    column(["c", "a", "b"], { pins: ["c"] })
  );
  expect(moves).toEqual([
    { _tag: "Goes", id: "c", leads: true, x: 0, y: 200 },
    { _tag: "Goes", id: "a", leads: false, x: 0, y: -100 },
    { _tag: "Goes", id: "b", leads: false, x: 0, y: -100 },
  ]);
});

it("shows which way a card went when its place is out of the document", () => {
  const all = ids(40);
  const [first = "", ...rest] = all;
  const unpinned = [...rest, first];
  expect(
    planMoves(
      column(all, { pins: [first], to: 12 }),
      column(unpinned, { to: 12 })
    ).leaves
  ).toEqual([{ id: first, toward: 1 }]);
  expect(
    planMoves(
      column(unpinned, { from: 30 }),
      column(all, { from: 30, pins: [first] }),
      3500
    ).leaves
  ).toEqual([{ id: first, toward: -1 }]);
});

it("slides a copy out from behind the note it is a copy of", () => {
  const { moves } = planMoves(
    column(["a", "original"]),
    column(["copy", "a", "original"], { copies: { copy: "original" } })
  );
  expect(moves[0]).toEqual({ _tag: "Emerges", id: "copy", x: 0, y: 200 });
});
