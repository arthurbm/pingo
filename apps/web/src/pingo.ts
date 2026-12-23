import type { Drawing } from "@pingo/mascot";
import { paper, paperBox, stillFace } from "@pingo/mascot";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

const drawn = <M>(
  h: Html.H<M>,
  { attrs, children, tag }: Drawing
): View.Input<M> =>
  h[tag].attrs(attrs).children(...children.map((child) => drawn(h, child)));

/**
 * Pingo at rest. For one that moves, use `MovingPingo`, which starts from this
 * drawing. `gradientId` must be unique on the page, so take it from `h.id`.
 */
export const PingoFace = <M>(h: Html.H<M>, gradientId: string) =>
  drawn(h, stillFace(gradientId));

/** The folded paper, in the box of the scene. */
export const sheets = <M>(h: Html.H<M>) =>
  paper.map((sheet) => drawn(h, sheet));

/** The paper plane alone. */
export const Plane = <M>(h: Html.H<M>) =>
  h.svg
    .class("size-full")
    .attrs({ "aria-hidden": "true", viewBox: paperBox })
    .children(...sheets(h));
