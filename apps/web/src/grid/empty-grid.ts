import type { Html } from "effect/ui/html";
import { PingoFlight } from "#mascot/scene";
import { situation } from "#notes/last-place";
import { keyLook, mainKey } from "#search/search-button";
import { listOf, text } from "#text";

const hintOf = (sees: readonly string[] | null) => {
  if (sees) {
    return text.emptyGridWork(listOf(sees));
  }
  return situation(0).onPhone
    ? text.emptyGridOnPhone
    : text.emptyGridHint(location.host);
};

/**
 * A grid with nothing on it: how the first **Note** gets there. `sees` names
 * the **Collections** of a work browser, and is `null` on a personal one.
 */
export const EmptyGrid = <M>(
  h: Html.H<M>,
  sees: readonly string[] | null,
  gradientId: string
) =>
  h.div
    .class(
      "mx-auto grid min-h-full max-w-102 grid-cols-[minmax(0,1fr)] content-center justify-items-center pb-15 text-center"
    )
    .children(
      h.div
        .class("w-84 max-w-full")
        .children(PingoFlight(h, gradientId, { shown: true })),
      h.h2
        .class("mt-6 text-balance font-bold text-2xl text-fg leading-tight")
        .children(text.emptyGrid),
      h.p.class("mt-2.5 text-pretty").children(hintOf(sees)),
      !situation(0).onPhone &&
        h.p
          .class("mt-5 text-[0.9375rem] text-soft")
          .children(
            text.emptyGridHere,
            " ",
            h.kbd.class(keyLook, "font-sans").children(`${mainKey} Enter`)
          )
    );
