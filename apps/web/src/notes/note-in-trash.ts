import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { text } from "#text";
import { RestoreButton } from "#trash/restore-button";

/** In place of where a **Note** goes, while the open one is in **Trash**. */
export const NoteInTrash = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "NoteInTrash",
  props: Schema.Struct({ id: Schema.String }),
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.section
      .class(
        "flex flex-none flex-wrap items-center gap-3 border-line border-t bg-panel px-5.5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-[0.9375rem] leading-5.5 md:px-14"
      )
      .children(
        h.p
          .class("min-w-52 flex-1 text-pretty text-soft")
          .children(text.trashEditHint),
        RestoreButton(h, { props: { id: h.props.id, look: "plain" } })
      ),
});
