import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { PingoFace, PingoFlight } from "#pingo";
import { AppRoute } from "#routes";
import { text } from "#text";
import { NoteField } from "./note-field.ts";
import { RefusedNote, refusalOf } from "./refused-note.ts";
import type { SaveStatus } from "./save-status.ts";
import { NoteSaveStatus } from "./save-status.ts";

const words: Record<SaveStatus, string | undefined> = {
  blank: undefined,
  NotFound: text.notSaved,
  retrying: text.retrying,
  Stale: text.notSaved,
  saved: text.saved,
  saving: text.saving,
  TooLong: text.notSaved,
};

/** Writes one **Note**, new or existing. It saves by itself. */
export const NoteEditor = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "NoteEditor",
  props: Schema.Struct({
    /** Whether it is on screen, and so holds the cursor. */
    active: Schema.Boolean,
    id: Schema.String,
    /** `capture` is the app's opening screen. `edit` came from reading. */
    purpose: Schema.Literals(["capture", "edit"]),
  }),
  queries: {
    status: { args: ({ props }) => ({ id: props.id }), query: NoteSaveStatus },
  },
})
  .make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => {
      const { active, id, purpose } = h.props;
      const status = AsyncResult.match(h.queries.status, {
        onFailure: () => "blank" as const,
        onInitial: () => "blank" as const,
        onSuccess: ({ value }) => value,
      });
      const reading = AppRoute.ReadNote.href({ params: { id } });
      const refusal = refusalOf(status);

      return h.form
        .on("submit", () => undefined, { preventDefault: "always" })
        .class("flex min-h-0 flex-1 flex-col")
        .children(
          h.header
            .class(
              "flex h-15 flex-none items-center gap-1.5 pr-2.5 pl-3.5 md:order-last md:h-16 md:px-14"
            )
            .children(
              purpose === "edit"
                ? h.a
                    .attrs({ "aria-label": text.backToReading, href: reading })
                    .class(
                      "grid size-11.5 place-items-center rounded-xl text-text md:hidden"
                    )
                    .children(Icon(h, "back"))
                : h.span
                    .class("size-11 flex-none md:hidden")
                    .children(PingoFace(h, h.id("header"))),
              purpose === "capture" &&
                status === "blank" &&
                h.span
                  .class("font-bold text-fg text-xl md:hidden")
                  .children("Pingo"),
              h.span
                .attr("role", "status")
                .class("min-w-0 text-sm text-soft")
                .children(words[status]),
              h.a
                .attr("href", AppRoute.Notes.href())
                .class(
                  "ml-auto flex h-11.5 flex-none items-center gap-2 rounded-xl px-2.5 text-[0.9375rem] text-text md:hidden"
                )
                .children(Icon(h, "list"), text.notes),
              purpose === "edit" &&
                h.a
                  .attr("href", reading)
                  .class(
                    "ml-auto flex min-h-10 items-center rounded-xl bg-control px-4 font-semibold text-fg max-md:hidden"
                  )
                  .children(text.done)
            ),
          h.div
            .class(
              "relative flex min-h-0 flex-1 flex-col px-5.5 pt-3 md:px-14 md:pt-3.5"
            )
            .children(
              h.textarea
                .key(`title-${id}`)
                .attrs({
                  "aria-label": text.title,
                  autocomplete: "off",
                  name: "title",
                  placeholder: text.title,
                  rows: "1",
                })
                .class(
                  "field-sizing-content mb-2.5 max-h-22 w-full max-w-160 flex-none resize-none font-bold text-2xl text-fg leading-tight placeholder-shown:mb-1.5 placeholder-shown:font-normal placeholder-shown:text-base placeholder-shown:leading-6 md:text-[1.625rem] md:placeholder-shown:mb-2 md:placeholder-shown:text-[1.0625rem] md:placeholder-shown:leading-9"
                )
                .onMount(NoteField({ field: "title", focused: false, id })),
              h.textarea
                .key(`body-${id}`)
                .attrs({
                  "aria-label": text.body,
                  autocomplete: "off",
                  name: "body",
                  placeholder: text.bodyHint,
                })
                .class(
                  "min-h-0 w-full max-w-160 flex-1 resize-none pb-3 text-lg leading-7 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:text-[1.0625rem] md:leading-6.75"
                )
                .onMount(NoteField({ field: "body", focused: active, id })),
              purpose === "capture" &&
                status === "blank" &&
                h.div
                  .class(
                    "pointer-events-none absolute inset-x-5.5 bottom-9 [@media(height<34rem)]:hidden md:hidden"
                  )
                  .children(PingoFlight(h, h.id("flight")))
            ),
          refusal && RefusedNote(h, { props: { id, reason: refusal } })
        );
    },
  })
  .pipe(Component.provide(NoteSaveStatus.layer));
