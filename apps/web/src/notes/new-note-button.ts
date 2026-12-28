import type { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { text } from "#text";

const looks = {
  bar: "h-12.5 w-14 md:h-10 md:w-11",
  /** Over the grid of a phone, within reach of the thumb. */
  floating:
    "absolute right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-3 size-15 rounded-2xl shadow-[0_8px_24px_var(--shadow)]",
};

/** **+**. Pressing it leaves the cursor, and the phone's keyboard, in the text. */
export const NewNoteButton = <M>(
  h: Html.H<M>,
  pressed: M,
  look: keyof typeof looks
) =>
  h.button
    .attrs({ "aria-label": text.newNote, title: text.newNote, type: "button" })
    .class(
      "grid flex-none place-items-center rounded-xl bg-solid text-on",
      looks[look]
    )
    .on("pointerdown", () => undefined, { preventDefault: "always" })
    .on("click", pressed)
    .children(Icon(h, "plus"));
