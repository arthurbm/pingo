import type { Html } from "effect/ui/html";
import type { IconName } from "./icons.ts";
import { Icon } from "./icons.ts";

/**
 * News that waits for the person, over whatever is on screen: a row above the
 * panes of a phone, and in the top bar of a computer. It opens the rest.
 */
export const noticePill = <M>(
  h: Html.H<M>,
  {
    clicked,
    details,
    icon,
    key,
    title,
  }: {
    readonly clicked: M;
    readonly details: string;
    readonly icon: IconName;
    readonly key: string;
    readonly title: string;
  }
) =>
  h.button
    .key(key)
    .attr("type", "button")
    .class(
      "flex items-center gap-3 rounded-2xl bg-control text-left text-fg starting:opacity-0 transition duration-move ease-out active:scale-100 motion-safe:starting:-translate-y-2.5 motion-reduce:duration-swap",
      "max-md:mx-3.5 max-md:mt-2.5 max-md:w-[calc(100%-1.75rem)] max-md:p-3 max-md:pl-3.5",
      "md:-translate-x-1/2 md:absolute md:top-2.5 md:left-1/2 md:h-10 md:rounded-xl md:px-3.5"
    )
    // Leaves the cursor in the text, which gets it back afterwards.
    .on("pointerdown", () => undefined, { preventDefault: "always" })
    .on("click", clicked)
    .children(
      Icon(h, icon),
      h.span
        .class("min-w-0 md:flex md:items-baseline md:gap-2.5")
        .children(
          h.b
            .class("line-clamp-2 font-semibold leading-5.5 md:line-clamp-1")
            .children(title),
          h.span
            .class("line-clamp-2 text-sm text-soft leading-5 md:line-clamp-1")
            .children(details)
        ),
      h.span
        .class("ml-auto text-soft [&_svg]:size-4")
        .children(Icon(h, "forward"))
    );
