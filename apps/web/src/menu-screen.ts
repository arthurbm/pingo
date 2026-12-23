import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Icon } from "./icons.ts";
import { AppRoute } from "./routes.ts";

/**
 * A screen that Pingo's menu opens: it fills a phone, and opens over the grid
 * of a computer. Its route needs a place in `service-worker.ts` and in `overOn`
 * of `app.ts`.
 */
export const menuScreen = <M, R = never>(
  h: Html.H<M>,
  {
    close,
    title,
  }: {
    /** Where its close button says it leads. */
    readonly close: string;
    readonly title: string;
  },
  ...content: readonly View.Input<M, R>[]
) =>
  h.div
    .class("flex min-h-0 flex-1 flex-col")
    .children(
      h.header
        .class(
          "flex min-h-15 flex-none items-center gap-3 py-1.5 pr-2.5 pl-5.5 md:mt-2 md:pr-4 md:pl-14"
        )
        .children(
          h.h1
            .class(
              "wrap-break-word min-w-0 text-balance font-bold text-fg text-xl leading-6"
            )
            .children(title),
          h.a
            .attrs({ "aria-label": close, href: AppRoute.Capture.href() })
            .class(
              "press ml-auto grid size-11.5 flex-none place-items-center rounded-xl text-text"
            )
            .children(Icon(h, "close"))
        ),
      h.div
        .class(
          "min-h-0 flex-1 overflow-y-auto px-5.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:px-14"
        )
        .children(h.div.class("max-w-160").children(...content))
    );
