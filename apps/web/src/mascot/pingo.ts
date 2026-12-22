import { makePingo } from "@pingo/mascot";

/** Every moving Pingo of this window. The face itself is in `@pingo/mascot`. */
export const pingo = makePingo({
  front: "toast",
  waits: true,
  writer: "header",
});
