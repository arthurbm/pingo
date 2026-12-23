import type { PinPlace } from "@pingo/domain";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { LocalNote } from "#notes/note-record";
import { movingLook, sortPins } from "#pins/sort-pins";
import { text } from "#text";
import { FRAME_LINES } from "./arrange.ts";
import type { Card } from "./layout.ts";
import type { noteCard } from "./note-card.ts";
import { cardName, gripLook } from "./note-card.ts";
import type { PinnedRow, PinnedRows } from "./pinned-rows.ts";
import { GAP, LINE } from "./shape.ts";

/** Rows that move together: one below another, they are a single column. */
const groupsOf = ({ lines, rows, size }: PinnedRows): readonly PinnedRow[] =>
  size === 1
    ? [{ cards: rows.flatMap(({ cards }) => cards), lines, top: 0 }]
    : rows;

/** What draws one card, and the look of one that can be moved. */
type DrawCard<M> = (
  note: LocalNote,
  card: Card,
  grip: View.Input<M>,
  look: string
) => ReturnType<typeof noteCard<M>>;

/** The pinned cards, in the rows that `isDrawn` says. */
export const pinnedCards = <M>(
  h: Html.H<M>,
  {
    above,
    atWork,
    isDrawn,
    moved,
    notes,
    placed,
    pressed,
  }: {
    /** Lines above all of them. */
    readonly above: number;
    readonly atWork: boolean;
    readonly isDrawn: (row: PinnedRow) => boolean;
    readonly moved: (pin: {
      readonly id: string;
      readonly place: PinPlace;
    }) => M;
    readonly notes: readonly LocalNote[];
    readonly placed: PinnedRows;
    /** A key on a card, while none of them is being moved. */
    readonly pressed: (event: Html.KeyPayload) => M | undefined;
  },
  draw: DrawCard<M>
) => {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const column = placed.size === 1;
  const look = [
    movingLook.any,
    column ? movingLook.vertical : movingLook.horizontal,
  ].join(" ");
  return sortPins(
    h,
    {
      across: placed.size,
      // Alone, it has nowhere to go.
      disabled: atWork || notes.length < 2,
      ids: notes.map(({ id }) => id),
      moved,
      nameOf: (id) => {
        const note = byId.get(id);
        return note ? cardName(note) : "";
      },
    },
    (sortable, { grip, moving }) =>
      sortable
        // Its rows are between it and the cards, where no `ul` may have them.
        .root(h.div)
        .attrs({ "aria-label": text.pinned, role: "list" })
        .attr("data-above", `${above * LINE}`)
        .class("relative")
        .style({ height: `${placed.lines * LINE - GAP}rem` })
        .on("keydown", (event) => (moving ? undefined : pressed(event)), {
          preventDefault: true,
        })
        .children(
          groupsOf(placed)
            .map((group, index) => ({ group, index }))
            .filter(({ group }) => isDrawn(group))
            .map(({ group, index }) =>
              sortable
                .list({ element: h.div, id: `${index}` })
                .key(`${index}`)
                .attr("role", "presentation")
                .class(
                  "absolute inset-x-0 has-[>[data-dragging]]:z-3 has-focus-within:z-1"
                )
                .style({
                  height: `${(group.lines + (column ? 0 : FRAME_LINES)) * LINE}rem`,
                  top: `${group.top * LINE}rem`,
                })
                .children(
                  group.cards.map((card) => {
                    const note = notes[card.index];
                    return (
                      note &&
                      sortable.item({
                        element: draw(
                          note,
                          { ...card, top: card.top - group.top },
                          grip(note.id, gripLook),
                          look
                        ),
                        id: note.id,
                      })
                    );
                  })
                )
            )
        )
  );
};
