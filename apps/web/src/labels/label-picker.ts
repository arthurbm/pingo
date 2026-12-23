import { labelFrom, MAX_LABELS, sameLabel } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { Icon } from "#icons";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { fold } from "#search/find";
import { sheet } from "#sheet";
import { text } from "#text";
import { isEscape, WayBack } from "#way-back";
import { ToggleLabel } from "./toggle-label.ts";

const PickerMessage = UiSchema.TaggedEnum({
  Clicked: { name: Schema.String, on: Schema.Boolean },
  Closed: {},
  Left: {},
  /** Enter, or the button of a phone's keyboard. */
  Submitted: {},
  Typed: { typed: Schema.String },
});
const PickerEvents = UiSchema.TaggedEnum({
  Closed: {},
  /** The sheet left the screen, for whoever knows better where the cursor goes. */
  Left: {},
});

const FIELD = "data-label-field";
/** The field is not controlled, as every one here. See `NoteField`. */
const EmptyField = Command.make("EmptyLabelField", {}, () =>
  Effect.sync(() => {
    const field = document.querySelector<HTMLInputElement>(`[${FIELD}]`);
    if (field) {
      field.value = "";
    }
  })
);

/** The ones whose name has what was typed, those that start with it first. */
const matching = (names: readonly string[], typed: string) => {
  const wanted = fold(typed.trim());
  const found = names.filter((name) => fold(name).includes(wanted));
  return wanted === ""
    ? found
    : [
        ...found.filter((name) => fold(name).startsWith(wanted)),
        ...found.filter((name) => !fold(name).startsWith(wanted)),
      ];
};

/** How many show at a time. */
const ROWS = 6;
const rowLook =
  "flex min-h-12 w-full items-center gap-3 -outline-offset-2 rounded-xl px-2.5 text-left text-fg hover:bg-tint active:scale-100 disabled:opacity-70";

/**
 * Chooses the **Labels** of a **Note**. Each tap counts at once. It opens over
 * whatever had the cursor, which gets it back at the same place.
 *
 * It offers what this browser knows, so a work browser neither suggests nor
 * notices a **Label** of a **Note** it does not see.
 */
export const LabelPicker = Html.component({
  events: PickerEvents,
  message: PickerMessage,
  model: Schema.Struct({ typed: Schema.String }),
  name: "LabelPicker",
  props: Schema.Struct({ id: Schema.String, open: Schema.Boolean }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ typed: "" }),
    update: {
      Clicked: ($, { name, on }) => {
        const next = $.set({ typed: "" }).run(
          ToggleLabel.make({ id: $.props.id, name, on })
        );
        return $.model.typed === ""
          ? next
          : next.run(EmptyField.make().pipe(Command.asNoop));
      },
      Closed: ($) => $.set({ typed: "" }).emit(PickerEvents.Closed()),
      Left: ($) => $.emit(PickerEvents.Left()),
      Submitted: ($) => {
        const typed = labelFrom($.model.typed);
        if (typed === undefined) {
          return $.model;
        }
        const book = bookOf($.queries.book);
        const mine = book?.notes.get($.props.id)?.labels ?? [];
        // Writing the name of one it has is no way to lose it.
        const has = mine.some((name) => sameLabel(name, typed));
        const next = $.set({ typed: "" }).run(
          EmptyField.make().pipe(Command.asNoop)
        );
        return has || mine.length >= MAX_LABELS
          ? next
          : next.run(
              ToggleLabel.make({
                id: $.props.id,
                name:
                  book?.labels.find((name) => sameLabel(name, typed)) ?? typed,
                on: true,
              })
            );
      },
      Typed: (_, { typed }) => ({ typed }),
    },
    view: (h, { typed }) => {
      const { id, open } = h.props;
      const book = bookOf(h.queries.book);
      const all = book?.labels ?? [];
      const mine = book?.notes.get(id)?.labels ?? [];
      const has = (each: string) => mine.some((mark) => sameLabel(mark, each));
      const full = mine.length >= MAX_LABELS;
      const name = labelFrom(typed);
      const shown = matching(all, typed);
      const isNew =
        name !== undefined && !all.some((other) => sameLabel(other, name));
      const words =
        (typed.trim() !== "" && name === undefined && text.labelTooLong) ||
        (full && text.labelsMost) ||
        (book?.labelsFull && text.labelsFull);

      return Dialog(h, {
        onEmit: {
          RequestedClose: () => PickerMessage.Closed(),
          RequestedOpen: () => undefined,
          Settled: (settled) =>
            settled.open ? undefined : PickerMessage.Left(),
        },
        props: { finalFocus: false, open },
        view: (dialog) =>
          h.div
            .onMount(WayBack({ open }))
            .on("keydown", (event) =>
              isEscape(event) ? PickerMessage.Closed() : undefined
            )
            .children(
              sheet(h, dialog, text.labels, [
                h.form
                  .on("submit", PickerMessage.Submitted(), {
                    preventDefault: "always",
                  })
                  .class(
                    "mt-3.5 flex h-13 items-center gap-2.5 rounded-xl border border-line bg-bg px-3.5 focus-within:border-accent"
                  )
                  .children(
                    h.span.class("text-soft").children(Icon(h, "label")),
                    dialog
                      .initialFocus(h.input)
                      .attrs({
                        "aria-label": text.labelField,
                        autocapitalize: "none",
                        autocomplete: "off",
                        [FIELD]: "",
                        enterkeyhint: "done",
                        placeholder: text.labelField,
                        spellcheck: "false",
                        type: "text",
                      })
                      .class(
                        "h-full min-w-0 flex-1 bg-transparent text-[1.0625rem] text-fg outline-none"
                      )
                      .on("input", ({ value }) =>
                        PickerMessage.Typed({ typed: value })
                      )
                  ),
                h.p
                  .attr("role", "status")
                  .class(
                    "mt-2 text-[0.9375rem] text-notice leading-5.5 empty:hidden"
                  )
                  .children(words),
                h.div
                  .attrs({ "aria-label": text.labels, role: "group" })
                  .class(
                    "-mx-2.5 mt-2 max-h-[40dvh] overflow-y-auto overscroll-contain [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin]"
                  )
                  // The same height whatever is typed, or the field would move.
                  .style({ height: `${Math.min(all.length + 1, ROWS) * 3}rem` })
                  .children(
                    isNew &&
                      name !== undefined &&
                      h.button
                        .key("create")
                        .attr("type", "button")
                        .disabled(full)
                        .class(rowLook, "font-semibold")
                        .on("click", PickerMessage.Clicked({ name, on: true }))
                        .children(
                          h.span.class("text-soft").children(Icon(h, "plus")),
                          h.span
                            .class("min-w-0 truncate")
                            .children(text.createLabel(name))
                        ),
                    shown.map((each) => {
                      const on = has(each);
                      return h.button
                        .key(`label-${each}`)
                        .attrs({
                          "aria-pressed": on ? "true" : "false",
                          type: "button",
                        })
                        .disabled(full && !on)
                        .class(rowLook)
                        .on(
                          "click",
                          PickerMessage.Clicked({ name: each, on: !on })
                        )
                        .children(
                          h.span
                            .class(
                              "grid size-5 flex-none place-items-center rounded-md border [&_svg]:size-3.5",
                              on
                                ? "border-transparent bg-solid text-on"
                                : "border-soft"
                            )
                            .children(on && Icon(h, "check")),
                          h.span
                            .class("wrap-anywhere line-clamp-2 min-w-0")
                            .children(each)
                        );
                    }),
                    all.length === 0 &&
                      typed.trim() === "" &&
                      h.p
                        .class("px-2.5 pt-2 text-pretty text-soft")
                        .children(text.labelsNone)
                  ),
                dialog
                  .close(
                    h.button.class(
                      "mt-3 min-h-12.5 w-full rounded-xl bg-control px-5 font-semibold text-fg"
                    )
                  )
                  .children(text.done),
              ])
            ),
      });
    },
  })
  .pipe(Component.provide([LiveNotes.layer, ToggleLabel.layer]));
