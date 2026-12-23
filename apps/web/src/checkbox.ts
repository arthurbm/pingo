import type { Html } from "effect/ui/html";
import { Icon } from "./icons.ts";

/** Something to turn on or off, as wide as its place, with its words beside it. */
export const checkbox = <M>(
  h: Html.H<M>,
  on: boolean,
  label: string,
  clicked: M
) =>
  h.button
    .attrs({
      "aria-checked": on ? "true" : "false",
      role: "checkbox",
      type: "button",
    })
    .class(
      "-mx-2.5 my-2 flex min-h-12 w-[calc(100%+1.25rem)] items-center gap-3 rounded-xl px-2.5 text-left font-medium text-fg active:scale-100"
    )
    .on("click", clicked)
    .children(
      h.span
        .class(
          "grid size-6 flex-none place-items-center rounded-md border-[1.5px] [&_svg]:size-4",
          on ? "border-accent bg-solid text-on" : "border-soft"
        )
        .children(on && Icon(h, "check")),
      label
    );
