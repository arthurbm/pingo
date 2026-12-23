import type { Collection } from "@pingo/domain";
import { CollectionColor, CollectionSymbol } from "@pingo/domain";
import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog, makeRadioGroup } from "effect/ui/kit";
import { collectionFailure } from "#failure";
import { Icon } from "#icons";
import { colorOf, symbolOf } from "#notes/destination";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { CollectionFailure } from "#notes/note-sync";
import { sheet, sheetAnswer } from "#sheet";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { Look, SaveCollection } from "./save-collection.ts";

const SymbolChoice = makeRadioGroup({ value: CollectionSymbol });
const ColorChoice = makeRadioGroup({ value: CollectionColor });

/** Why it was not saved. `Same` is a name that another one has. */
const Problem = Schema.Union([
  CollectionFailure,
  Schema.Literals(["Gone", "NoName", "Same"]),
]);

const FormMessage = UiSchema.TaggedEnum({
  Answered: { outcome: SaveCollection.success },
  AskedRemove: {},
  /** The sheet is gone. */
  Closed: {},
  PickedColor: { color: CollectionColor },
  PickedSymbol: { symbol: CollectionSymbol },
  RequestedClose: {},
  Submitted: { name: Schema.String },
});
const FormEvents = UiSchema.TaggedEnum({
  AskedRemove: { id: Schema.String },
  Closed: {},
});

const wordsOf = (problem: typeof Problem.Type): string => {
  switch (problem) {
    case "Full":
      return text.collectionsAtLimit;
    case "Gone":
      return text.collectionGone;
    case "NoName":
      return text.nameNeeded;
    case "Same":
      return text.nameTaken;
    default:
      return collectionFailure(problem);
  }
};

const isSame = (a: string, b: string) =>
  a.toLocaleLowerCase() === b.toLocaleLowerCase();

const label = "mt-4 mb-1.5 font-semibold text-fg text-sm";
const ring = "bg-tint shadow-[inset_0_0_0_2px_var(--accent)]";

/**
 * Name, icon and color of a **Collection**, new or not. Mounting it opens the
 * sheet, and `Closed` says that it may go.
 */
export const CollectionForm = Html.component({
  events: FormEvents,
  message: FormMessage,
  model: Schema.Struct({
    color: CollectionColor,
    open: Schema.Boolean,
    problem: Schema.NullOr(Problem),
    /** What the person asked for on the way out. */
    removing: Schema.Boolean,
    symbol: CollectionSymbol,
  }),
  name: "CollectionForm",
  props: Schema.Struct({
    /** As it was when the form opened. `null` for a new one. */
    known: Schema.NullOr(Schema.Struct({ ...Look.fields, id: Schema.String })),
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: ($) => ({
      // Always the same start. One that avoids the colors in use would tell a
      // work browser that there are others.
      color: $.props.known?.color ?? "blue",
      open: true,
      problem: null,
      removing: false,
      symbol: $.props.known?.symbol ?? "briefcase",
    }),
    update: {
      Answered: ($, { outcome }) =>
        outcome === "Saved"
          ? $.evolve({ open: false }).send(
              Toast,
              toast.Said({
                mood: "glad",
                words: $.props.known
                  ? text.collectionSaved
                  : text.collectionCreated,
              })
            )
          : $.evolve({ problem: outcome }),
      AskedRemove: ($) => $.evolve({ open: false, removing: true }),
      Closed: ($) => {
        const { known } = $.props;
        return $.emit(
          $.model.removing && known
            ? FormEvents.AskedRemove({ id: known.id })
            : FormEvents.Closed()
        );
      },
      PickedColor: ($, { color }) => $.evolve({ color }),
      PickedSymbol: ($, { symbol }) => $.evolve({ symbol }),
      RequestedClose: ($) => $.evolve({ open: false }),
      Submitted: ($, { name: typed }) => {
        const { known } = $.props;
        const { color, symbol } = $.model;
        const name = typed.trim();
        if (name === "") {
          return $.evolve({ problem: "NoName" });
        }
        const others: readonly Collection[] =
          bookOf($.queries.book)?.collections ?? [];
        // Two with one name would not say which one work sees.
        if (
          others.some(
            (other) => other.id !== known?.id && isSame(other.name, name)
          )
        ) {
          return $.evolve({ problem: "Same" });
        }
        return $.evolve({ problem: null }).run(
          SaveCollection.make({
            id: known?.id ?? null,
            look: { color, name, symbol },
          }).pipe(Command.map((outcome) => FormMessage.Answered({ outcome })))
        );
      },
    },
    view: (h, { color, open, problem, symbol }) => {
      const { known } = h.props;
      // On a phone the keyboard would cover the colors of one that has a name.
      const takesCursor = !known || matchMedia("(pointer: fine)").matches;
      return Dialog(h, {
        onEmit: {
          RequestedClose: () => FormMessage.RequestedClose(),
          RequestedOpen: () => undefined,
          Settled: (settled) =>
            settled.open ? undefined : FormMessage.Closed(),
        },
        props: { open },
        view: (dialog) =>
          h.div(
            sheet(h, dialog, known ? text.editCollection : text.newCollection, [
              h.form
                .on("submit", ({ fields }) =>
                  FormMessage.Submitted({ name: fields.name ?? "" })
                )
                .children(
                  h.div
                    .class(
                      "mt-4 flex h-13 items-center gap-2.5 rounded-xl border border-line bg-bg pl-3.5 focus-within:border-accent"
                    )
                    .children(
                      h.span
                        .class(colorOf(color), "[&_svg]:size-6")
                        .children(Icon(h, symbol)),
                      (takesCursor ? dialog.initialFocus(h.input) : h.input)
                        // Uncontrolled, as every field here. See `NoteField`.
                        .attrs({
                          "aria-label": text.collectionName,
                          autocomplete: "off",
                          maxlength: "60",
                          name: "name",
                          placeholder: text.collectionName,
                          type: "text",
                          value: known?.name ?? "",
                        })
                        .class(
                          "h-full min-w-0 flex-1 rounded-r-xl bg-transparent pr-3.5 text-[1.0625rem] text-fg outline-none"
                        )
                    ),
                  problem !== null &&
                    h.p
                      .attr("role", "alert")
                      .class("mt-2 text-[0.9375rem] text-notice leading-5.5")
                      .children(wordsOf(problem)),
                  h.h3.class(label).children(text.icon),
                  SymbolChoice(h, {
                    key: "symbol",
                    onEmit: {
                      Picked: ({ value }) =>
                        FormMessage.PickedSymbol({ symbol: value }),
                    },
                    props: {
                      items: CollectionSymbol.literals.map((value) => ({
                        value,
                      })),
                      value: symbol,
                    },
                    view: (group) =>
                      group
                        .root(h.div.attr("aria-label", text.icon))
                        .class(
                          "-mx-1 grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-1"
                        )
                        .children(
                          CollectionSymbol.literals.map((value) =>
                            group
                              .radio({ element: h.button, value })
                              .attrs({
                                "aria-label": text.symbolNames[value],
                                title: text.symbolNames[value],
                              })
                              .class(
                                "grid h-12 place-items-center rounded-xl",
                                value === symbol
                                  ? `${colorOf(color)} ${ring}`
                                  : "text-text hover:bg-tint"
                              )
                              .children(Icon(h, value))
                          )
                        ),
                  }),
                  h.h3.class(label).children(text.color),
                  ColorChoice(h, {
                    key: "color",
                    onEmit: {
                      Picked: ({ value }) =>
                        FormMessage.PickedColor({ color: value }),
                    },
                    props: {
                      items: CollectionColor.literals.map((value) => ({
                        value,
                      })),
                      value: color,
                    },
                    view: (group) =>
                      group
                        .root(h.div.attr("aria-label", text.color))
                        .class(
                          "-mx-1 grid grid-cols-[repeat(auto-fit,minmax(3.25rem,1fr))] gap-1"
                        )
                        .children(
                          CollectionColor.literals.map((value) =>
                            group
                              .radio({ element: h.button, value })
                              .class(
                                "flex flex-col items-center gap-1 rounded-xl pt-2 pb-1.5 text-[0.8125rem] leading-4.5",
                                value === color
                                  ? `font-bold text-fg ${ring}`
                                  : "text-text hover:bg-tint"
                              )
                              .children(
                                h.span
                                  .class(
                                    colorOf(value),
                                    "size-7 rounded-full bg-current"
                                  )
                                  .attr("aria-hidden", "true"),
                                text.colorNames[value]
                              )
                          )
                        ),
                  }),
                  h.div.class("mt-5 flex flex-wrap gap-2.5").children(
                    dialog
                      .close(
                        takesCursor
                          ? h.button.class(sheetAnswer.plain)
                          : dialog.initialFocus(
                              h.button.class(sheetAnswer.plain)
                            )
                      )
                      .children(text.cancel),
                    h.button
                      .attr("type", "submit")
                      .disabled(h.isRunning(SaveCollection))
                      .class(sheetAnswer.main)
                      .children(known ? text.save : text.create)
                  )
                ),
              known &&
                h.button
                  .attr("type", "button")
                  .class(
                    "mt-2 flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl font-semibold text-text hover:bg-tint [&_svg]:text-soft"
                  )
                  .on("click", FormMessage.AskedRemove())
                  .children(Icon(h, "trash"), text.deleteCollection),
            ])
          ),
      });
    },
  })
  .pipe(Component.provide([LiveNotes.layer, SaveCollection.layer]));

/** What the form starts with. */
export const knownFrom = (collection: Collection) => ({
  color: collection.color,
  id: collection.id,
  name: collection.name,
  symbol: symbolOf(collection),
});
