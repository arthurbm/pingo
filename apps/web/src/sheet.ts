import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { AlertDialogParts } from "effect/ui/kit";
import { KeepsFocusInSight } from "#focus-in-sight";
import { CoversPingo } from "#mascot/covers";

/**
 * The look of every dialog: a sheet from the bottom of a phone, a small window
 * on a computer. Draws nothing while the dialog is closed.
 */
export const sheet = <M>(
  h: Html.H<M>,
  dialog: AlertDialogParts,
  title: string,
  content: readonly View.Input<M>[],
  /** `clear` hardly dims the page, for what changes how it looks. */
  { clear = false }: { readonly clear?: boolean } = {}
) =>
  dialog
    .portal(h.div)
    ?.children(
      dialog.backdrop(
        h.div.class(
          "fixed inset-0",
          clear ? "bg-shade/30" : "bg-shade",
          "transition-opacity duration-swap ease-out data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none"
        )
      ),
      dialog
        .viewport(
          h.div.class(
            "fixed inset-0 flex items-end md:items-center md:justify-center md:p-4"
          )
        )
        .children(
          dialog
            .popup(
              h.div.class(
                "max-h-full w-full overflow-y-auto rounded-t-[1.25rem] bg-panel px-5.5 pt-5 pb-[calc(1.125rem+env(safe-area-inset-bottom))] text-text outline-none transition duration-sheet ease-drawer data-ending-style:translate-y-full data-starting-style:translate-y-full motion-reduce:transition-none",
                "md:w-105 md:rounded-2xl md:border md:border-line md:shadow-[0_24px_70px_var(--shadow)] md:pb-5 md:duration-swap md:data-ending-style:translate-y-2 md:data-starting-style:translate-y-2 md:data-ending-style:opacity-0 md:data-starting-style:opacity-0"
              )
            )
            .children(
              dialog
                .title(
                  h.h2.class(
                    "text-balance font-bold text-fg text-xl leading-tight"
                  )
                )
                .children(title),
              ...content,
              h.span.attr("hidden", "").onMount(CoversPingo()),
              h.span.attr("hidden", "").onMount(KeepsFocusInSight())
            )
        )
    );

/** The two answers at the bottom of a sheet. */
export const sheetAnswer = {
  main: "min-h-12.5 flex-1 rounded-xl bg-solid px-4 font-semibold text-on disabled:opacity-70",
  plain:
    "min-h-12.5 rounded-xl bg-control px-5 font-semibold text-fg disabled:opacity-70",
};
