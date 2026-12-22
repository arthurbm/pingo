import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { text } from "#text";
import { Search, search } from "./search.ts";

const APPLE = /Mac|iPhone|iPad/u;
/** The key that starts a shortcut on this device. */
export const mainKey = APPLE.test(navigator.platform) ? "⌘" : "Ctrl";

/** One key or a combination, as printed on a keyboard. */
export const keyLook =
  "whitespace-nowrap rounded-[0.3125rem] border border-line px-1.5 text-[0.8125rem] leading-4.75";

const SearchButtonMessage = UiSchema.TaggedEnum({ Clicked: {} });

/** Opens the search: an icon on a phone, a field-like button on a computer. */
export const SearchButton = Html.component({
  message: SearchButtonMessage,
  model: Schema.Null,
  name: "SearchButton",
}).make({
  init: () => null,
  update: { Clicked: ($) => $.send(Search, search.Asked()) },
  view: (h) =>
    h.button
      .attrs({
        "aria-haspopup": "dialog",
        "aria-keyshortcuts": "Control+K Meta+K",
        type: "button",
      })
      .class(
        "flex flex-none items-center gap-2.25 text-soft max-md:size-11.5 max-md:justify-center max-md:rounded-xl max-md:text-text md:h-10 md:w-62.5 md:rounded-[0.6875rem] md:border md:border-line md:bg-panel md:pr-2.25 md:pl-3"
      )
      // Leaves the cursor in the text, which gets it back afterwards.
      .on("pointerdown", () => undefined, { preventDefault: "always" })
      .on("click", SearchButtonMessage.Clicked())
      .children(
        Icon(h, "search"),
        h.span.class("max-md:sr-only").children(text.search),
        h.span
          .attr("aria-hidden", "true")
          .class(keyLook, "ml-auto max-md:hidden")
          .children(`${mainKey} K`)
      ),
});
