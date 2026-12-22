import type { Html } from "effect/ui/html";
import { Plane } from "#pingo";
import { text } from "#text";

/** Long enough to look for the word after the movement caught the eye. */
export const FRESH_FOR = "6 seconds";

/** On a **Note** that just came from another device, with the plane it took. */
export const freshBadge = <M>(h: Html.H<M>) =>
  h.b
    .class(
      "mr-2 inline-flex items-center gap-1.25 align-bottom font-semibold text-accent"
    )
    .children(
      h.span.class("lands h-3.25 w-5 flex-none").children(Plane(h)),
      text.fresh
    );
