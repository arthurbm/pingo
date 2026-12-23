import { expect, it } from "vitest";
import { FRAME_LINES } from "#grid/arrange";
import type { Arrangement, Written } from "#grid/layout";
import { Layout } from "#grid/layout";

const words = "nota café reunião depois mercado ideia texto trabalho ".repeat(
  9
);

/** Notes of every length, always the same ones, newest first. */
const some = (count: number): readonly Written[] => {
  let seed = 11;
  return Array.from({ length: count }, (_, index) => {
    seed = (seed * 16_807) % 2_147_483_647;
    const length = 8 + Math.floor(450 * (seed / 2_147_483_647) ** 3);
    return {
      body: words.slice(0, length),
      id: `note-${seed}`,
      title: index % 4 === 0 ? "Um título" : "",
    };
  });
};

const room = { column: 7.25, columns: 12, widthOf: () => 0.5 };
const all = { still: false, until: Number.POSITIVE_INFINITY };

const placesOf = ({ cards }: Arrangement) =>
  new Map(
    cards.map(({ column, id, lines, span }) => [
      id,
      [column, span, lines].join(),
    ])
  );
const movedBetween = (before: Arrangement, after: Arrangement) => {
  const next = placesOf(after);
  return Array.from(placesOf(before)).filter(
    ([id, place]) => next.get(id) !== place
  ).length;
};

it("leaves no holes where pages meet", () => {
  const { cards, complete, lines } = new Layout().arrange(some(600), room, all);
  expect(complete).toBe(true);
  expect(cards.map(({ index }) => index)).toEqual(cards.map((_, i) => i));
  const last = cards.at(-1)?.top ?? 0;
  const area = cards
    .filter(({ top }) => top < last)
    .reduce((sum, card) => sum + card.span * (card.lines + FRAME_LINES), 0);
  // A tall last block may reach below `last`, and the last row may be open.
  expect(area).toBeGreaterThanOrEqual(last * room.columns);
  expect(lines).toBeGreaterThan(last);
});

it("arranges what is on screen and guesses the height of the rest", () => {
  const notes = some(5000);
  const first = new Layout().arrange(notes, room, { still: false, until: 80 });
  expect(first.complete).toBe(false);
  expect(first.cards.length).toBeLessThan(200);
  const whole = new Layout().arrange(notes, room, all);
  expect(whole.cards.slice(0, first.cards.length)).toEqual(first.cards);
  expect(first.lines / whole.lines).toBeGreaterThan(0.8);
  expect(first.lines / whole.lines).toBeLessThan(1.25);
});

it("moves only the cards near a note that arrives or leaves", () => {
  const notes = some(600);
  const layout = new Layout();
  const before = layout.arrange(notes, room, all);
  const newest = { body: "chegou agora", id: "newest", title: "" };
  expect(
    movedBetween(before, layout.arrange([newest, ...notes], room, all))
  ).toBeLessThan(60);
  expect(
    movedBetween(before, layout.arrange(notes.toSpliced(300, 1), room, all))
  ).toBeLessThan(60);
});

it("closes the gaps of notes put away with the cards around them, and undo opens them", () => {
  const notes = some(60);
  const layout = new Layout();
  let order: readonly Written[] = notes;
  let before = layout.arrange(order, room, all);
  for (let count = 0; count < 10; count += 1) {
    const fewer = order.toSpliced(3, 1);
    const after = layout.arrange(fewer, room, all);
    // The one that left is among them.
    expect(movedBetween(before, after)).toBeLessThan(18);

    const back = layout.arrange([...order], room, all);
    expect(back.cards).toEqual(before.cards);
    order = fewer;
    before = layout.arrange([...order], room, all);
    expect(before.cards).toEqual(after.cards);
  }
});

it("keeps the size of a card whose text changes while someone looks", () => {
  const notes = some(60);
  const layout = new Layout();
  const before = layout.arrange(notes, room, all);
  const longer = notes.map((note, index) =>
    index === 5 ? { ...note, body: words } : note
  );
  const held = layout.arrange(longer, room, { ...all, still: true });
  expect(held.cards).toEqual(before.cards);
  const after = layout.arrange([...longer], room, all);
  expect(after.cards[5]).not.toEqual(before.cards[5]);
});
