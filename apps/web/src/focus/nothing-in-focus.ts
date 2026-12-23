import type { Html } from "effect/ui/html";
import { destinationOf } from "#notes/destination";
import type { NoteBook } from "#notes/note-sync";
import { text } from "#text";
import type { FocusOn } from "./focus.ts";

/** What a list says when only its filter leaves it empty. */
export const nothingInFocus = <M>(
  h: Html.H<M>,
  { collections }: NoteBook,
  focus: NonNullable<FocusOn>
) => {
  const words = () => {
    if ("label" in focus) {
      return text.emptyLabel(focus.label);
    }
    return focus.collection === null
      ? text.emptyInbox
      : text.emptyCollection(destinationOf(collections, focus.collection).name);
  };
  return h.p.class("py-3 text-pretty text-soft").children(words());
};
