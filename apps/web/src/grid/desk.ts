import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { GrowsFromCard } from "./grow.ts";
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
 * Every **Note** on the grid, and over it the one being read or written, which
 * fills a phone. The grid stays as it was, so closing gives back the same place.
 */
export const Desk = <M, R = never, Around = never>(
  h: Html.H<M>,
  {
    around,
    clickedBeside,
    over,
    atWork,
    searching,
  }: {
    /**
     * What a phone has above the grid and floating over it. A computer has its
     * bar above all of this.
     */
    readonly around?:
      | {
          readonly above: View.Input<M, Around>;
          readonly below: View.Input<M, Around>;
        }
      | undefined;
    /** `undefined` where a stray click may not close anything. */
    readonly clickedBeside: M | undefined;
    readonly over: Over | null;
    readonly atWork: boolean;
    readonly searching: boolean;
  },
  content: View.Input<M, R>
) =>
  h.main.class("relative min-h-0 flex-1").children(
    h.div
      .attr("inert", over ? "" : undefined)
      // Nothing that moves in it may go over what is open.
      .class(
        "absolute inset-0 isolate flex flex-col",
        // Where what is open fills the screen, nothing under it is there for
        // anybody, once it has grown over it.
        over &&
          "max-md:invisible max-md:[transition:visibility_0s_var(--transition-duration-move)]"
      )
      .children(
        around?.above,
        NoteGrid(h, {
          props: {
            over: over?.id ?? null,
            atWork,
            searching,
          },
        }),
        around?.below
      ),
    h.div
      .key("beside")
      .attr("data-shade", "")
      .class(
        "absolute inset-0 bg-shade max-md:hidden",
        !over && "pointer-events-none opacity-0"
      )
      .on("click", () => (over ? clickedBeside : undefined)),
    h.div
      .key("surface")
      .attr("aria-hidden", "true")
      .class(
        "pointer-events-none absolute origin-top-left border border-line bg-bg opacity-0 md:rounded-2xl md:shadow-[0_24px_70px_var(--shadow)]"
      )
      .onMount(GrowsFromCard()),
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
              "data-panel": over.id,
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
