import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { NoteGrid } from "./note-grid.ts";

/** What is open over the grid. */
export interface Over {
  /** The ID of a **Note**, or another name. The cursor goes back by it. */
  readonly id: string;
  /** What it is, for a screen reader. */
  readonly label: string;
  /** Whether a part of it takes the cursor by itself. */
  readonly takesCursor: boolean;
  /** Writing needs all the height there is. Anything else takes what it uses. */
  readonly tall: boolean;
}

/**
 * The screen of a computer under its top bar: every **Note** on the grid, and
 * over it the one being read or written. The grid stays as it was, so closing
 * gives back the same place.
 */
export const Desk = <M, R = never>(
  h: Html.H<M>,
  {
    clickedBeside,
    over,
    readOnly,
    searching,
  }: {
    /** `undefined` where a stray click may not close anything. */
    readonly clickedBeside: M | undefined;
    readonly over: Over | null;
    readonly readOnly: boolean;
    readonly searching: boolean;
  },
  content: View.Input<M, R>
) =>
  h.main.class("relative min-h-0 flex-1").children(
    h.div
      .attr("inert", over ? "" : undefined)
      .class("absolute inset-0 flex flex-col")
      .children(
        NoteGrid(h, { props: { over: over?.id ?? null, readOnly, searching } })
      ),
    over &&
      h.div
        .key("beside")
        .class("absolute inset-0 bg-shade max-md:hidden")
        .on("click", () => clickedBeside),
    over &&
      h.div
        .key("over")
        .class(
          "pointer-events-none absolute inset-0 flex items-start justify-center md:p-6"
        )
        .children(
          h.section
            .attrs({
              "aria-label": over.label,
              "data-scroller": over.takesCursor ? undefined : over.id,
              tabindex: "-1",
            })
            .class(
              "pointer-events-auto relative flex max-h-full w-full flex-col overflow-hidden bg-bg outline-none max-md:h-full md:max-w-188 md:rounded-2xl md:border md:border-line md:has-[[data-scroller]:focus-visible]:border-accent/70 md:shadow-[0_24px_70px_var(--shadow)]",
              over.tall && "md:h-176"
            )
            .children(content)
        )
  );
