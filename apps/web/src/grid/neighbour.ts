import type { Card } from "./layout.ts";

export const MOVE_KEYS = [
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "End",
  "Home",
] as const;
export type MoveKey = (typeof MOVE_KEYS)[number];

export const isMoveKey = (key: string): key is MoveKey =>
  MOVE_KEYS.some((known) => known === key);

/** Farther from this card than any card in the next row. */
const NEARBY = 60;

const middle = ({ column, span }: Card) => column + span / 2;

/** The first card in this direction, and of those side by side the closest. */
const vertical = (cards: readonly Card[], from: Card, down: boolean) => {
  const near = down
    ? cards.slice(from.index + 1, from.index + NEARBY)
    : cards.slice(Math.max(0, from.index - NEARBY), from.index);
  const beyond = near.filter((card) =>
    down ? card.top >= from.top + from.lines : card.top + card.lines <= from.top
  );
  const isOver = (card: Card) =>
    card.column < from.column + from.span &&
    card.column + card.span > from.column;
  const facing = beyond.filter(isOver);
  const gap = (card: Card) =>
    down ? card.top - from.top : from.top - card.top - card.lines;
  return (facing.length > 0 ? facing : beyond).reduce<Card | undefined>(
    (best, card) => {
      const nearer = best && gap(card) - gap(best);
      return nearer === undefined ||
        nearer < 0 ||
        (nearer === 0 &&
          Math.abs(middle(card) - middle(from)) <
            Math.abs(middle(best ?? card) - middle(from)))
        ? card
        : best;
    },
    undefined
  );
};

/**
 * Where a key leads from the card at `index`, as a position among `count`
 * notes. Left and right follow the order of the notes, up and down the eye.
 */
export const neighbour = (
  cards: readonly Card[],
  index: number,
  key: MoveKey,
  count: number
): number => {
  const from = cards[index];
  switch (key) {
    case "ArrowLeft":
      return Math.max(0, index - 1);
    case "ArrowRight":
      return Math.min(count - 1, index + 1);
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return (
        (from && vertical(cards, from, key === "ArrowDown")?.index) ?? index
      );
  }
};
