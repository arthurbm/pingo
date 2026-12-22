import type { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { text } from "#text";

/** **+**. Pressing it leaves the cursor, and the phone's keyboard, in the text. */
export const NewNoteButton = <M>(h: Html.H<M>, pressed: M) =>
  h.button
    .attrs({ "aria-label": text.newNote, title: text.newNote, type: "button" })
    .class(
      "grid h-12.5 w-14 flex-none place-items-center rounded-xl bg-solid text-on transition-transform duration-150 ease-out active:scale-96 motion-reduce:transition-none md:h-10 md:w-11"
    )
    .on("pointerdown", () => undefined, { preventDefault: "always" })
    .on("click", pressed)
    .children(Icon(h, "plus"));
