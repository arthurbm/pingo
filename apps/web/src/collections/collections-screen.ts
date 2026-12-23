import type { Collection } from "@pingo/domain";
import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { Icon } from "#icons";
import { menuScreen } from "#menu-screen";
import { absence } from "#notes/absence";
import { colorOf, isShared, symbolOf } from "#notes/destination";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { text } from "#text";
import { CollectionForm, knownFrom } from "./collection-form.ts";
import { countIn, RemoveCollection } from "./remove-collection.ts";
import { SetFavorite } from "./set-favorite.ts";

/** What is open over the list. */
const Over = UiSchema.TaggedEnum({
  Form: { id: Schema.NullOr(Schema.String) },
  Remove: { id: Schema.String, name: Schema.String },
});

const ScreenMessage = UiSchema.TaggedEnum({
  Answered: { problem: Schema.NullOr(Schema.String) },
  AskedRemove: { id: Schema.String },
  ClickedEdit: { id: Schema.String },
  ClickedFavorite: { favorite: Schema.Boolean, id: Schema.String },
  ClickedNew: {},
  /** Whatever was open is gone, and so is the **Collection** if `removed`. */
  Closed: { removed: Schema.Boolean },
});

const NewButton = Html.ref("NewCollection", "button");

/** Every **Collection**, and what the owner can do with it. */
export const CollectionsScreen = Html.component({
  message: ScreenMessage,
  model: Schema.Struct({
    over: Schema.NullOr(Over),
    /** Why the last change of a favorite did not work. */
    problem: Schema.NullOr(Schema.String),
  }),
  name: "CollectionsScreen",
  /** Where its close button says it leads. */
  props: Schema.Struct({ close: Schema.String }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ over: null, problem: null }),
    update: {
      Answered: ($, { problem }) => $.evolve({ problem }),
      AskedRemove: ($, { id }) => {
        const collection = bookOf($.queries.book)?.collections.find(
          (known) => known.id === id
        );
        return $.evolve({
          over: collection ? Over.Remove({ id, name: collection.name }) : null,
        });
      },
      ClickedEdit: ($, { id }) =>
        $.evolve({ over: Over.Form({ id }), problem: null }),
      ClickedFavorite: ($, { favorite, id }) =>
        $.evolve({ problem: null }).run(
          SetFavorite.make({ favorite, id }).pipe(
            Command.map((problem) => ScreenMessage.Answered({ problem }))
          )
        ),
      ClickedNew: ($) =>
        $.evolve({ over: Over.Form({ id: null }), problem: null }),
      Closed: ($, { removed }) => {
        const next = $.evolve({ over: null });
        // What had the cursor before is not there any more.
        return removed
          ? next.run(
              HtmlCommand.Focus.make({ ref: NewButton }).pipe(Command.asNoop)
            )
          : next;
      },
    },
    view: (h, { over, problem }) => {
      const book = bookOf(h.queries.book);
      const collections: readonly Collection[] = book?.collections ?? [];
      const missing = absence(book, text.signedOut);
      const editing =
        over?._tag === "Form"
          ? collections.find(({ id }) => id === over.id)
          : undefined;
      const row = (collection: Collection) => {
        const { color, favorite = false, id, name } = collection;
        const shared = isShared(collection);
        const star = h.button
          .attrs({
            "aria-label": text.favoriteOf(name),
            "aria-pressed": favorite ? "true" : "false",
            title: favorite ? text.unmarkFavorite : text.markFavorite,
            type: "button",
          })
          .class(
            "grid size-tap flex-none place-items-center rounded-xl hover:bg-tint",
            favorite
              ? "text-accent [&_path]:fill-current"
              : "text-soft hover:text-fg"
          )
          .on(
            "click",
            ScreenMessage.ClickedFavorite({ favorite: !favorite, id })
          )
          .children(Icon(h, "star"));
        const details = h.span
          .class("block text-sm leading-5")
          .class(shared ? "text-notice" : "text-soft")
          .children(
            [
              // Without the full list, any number would be wrong.
              book?.complete && text.noteCount(countIn(book, id)),
              shared && text.visibleAtWork,
            ]
              .filter(Boolean)
              .join(" · ")
          );
        return h.li
          .key(id)
          .class(
            "relative flex items-center gap-1 border-line border-t py-2 first:border-t-0"
          )
          .children(
            h.button
              .attrs({ "aria-label": text.editOf(name), type: "button" })
              .class(
                "-ml-2.5 flex min-h-13 min-w-0 flex-1 items-center gap-3.5 rounded-xl px-2.5 text-left hover:bg-tint active:scale-100"
              )
              .on("click", ScreenMessage.ClickedEdit({ id }))
              .children(
                h.span
                  .class(colorOf(color), "[&_svg]:size-6")
                  .children(Icon(h, symbolOf(collection))),
                h.span
                  .class("min-w-0 flex-1")
                  .children(
                    h.b
                      .class(
                        "wrap-anywhere line-clamp-2 font-semibold text-fg leading-5.5"
                      )
                      .children(name),
                    details
                  )
              ),
            star
          );
      };
      return h.div.class("contents").children(
        menuScreen(
          h,
          { close: h.props.close, title: text.collections },
          missing !== undefined &&
            h.p
              .attr("role", "status")
              .class("text-pretty py-3 text-soft")
              .children(missing),
          h.p
            .class("text-pretty pb-3 text-soft leading-5.5")
            .children(text.collectionsHint),
          collections.length > 0 && h.ul(collections.map(row)),
          problem !== null &&
            h.p
              .attr("role", "alert")
              .class("mt-3 text-[0.9375rem] text-notice leading-5.5")
              .children(problem),
          h.button
            .ref(NewButton)
            .attr("type", "button")
            .class(
              "mt-3 flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-control px-4 font-semibold text-fg max-md:w-full"
            )
            .on("click", ScreenMessage.ClickedNew())
            .children(Icon(h, "plus"), text.newCollection)
        ),
        over?._tag === "Form" &&
          CollectionForm(h, {
            key: over.id ?? "new",
            onEmit: {
              AskedRemove: ({ id }) => ScreenMessage.AskedRemove({ id }),
              Closed: () => ScreenMessage.Closed({ removed: false }),
            },
            props: { known: editing ? knownFrom(editing) : null },
          }),
        over?._tag === "Remove" &&
          RemoveCollection(h, {
            key: over.id,
            onEmit: {
              Closed: ({ removed }) => ScreenMessage.Closed({ removed }),
            },
            props: { id: over.id, name: over.name },
          })
      );
    },
  })
  .pipe(Component.provide([LiveNotes.layer, SetFavorite.layer]));
