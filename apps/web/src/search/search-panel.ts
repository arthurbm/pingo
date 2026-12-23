import { Effect, Schema } from "effect";
import type { View } from "effect/ui";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { MovingPingo } from "#mascot/face";
import { absence } from "#notes/absence";
import { CopyBody } from "#notes/copy-body";
import { destinationOf } from "#notes/destination";
import { bookOf, LiveNotes } from "#notes/live-notes";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { TakeCursor } from "#take-cursor";
import { listOf, text, whenOf } from "#text";
import { KeepKeys, StayInDialog } from "#way-back";
import type { Line, Passage } from "./find.ts";
import { find, passage, readable } from "./find.ts";
import { KnowWords } from "./know-words.ts";
import { findNear, nearWordIn } from "./near.ts";
import {
  chosenFrom,
  hitsIn,
  MOST_NEAR,
  shownFrom,
  stepFrom,
} from "./results.ts";
import { keyLook, mainKey } from "./search-button.ts";

/** More than fits on a line. A screen reader says all of it. */
const FIRST_LINE = 120;

const SearchPanelMessage = UiSchema.TaggedEnum({
  /** The notes changed, or just came. */
  Changed: {},
  ClickedClose: {},
  Copied: {
    id: Schema.String,
    outcome: Schema.Literals(["copied", "gone", "refused"]),
  },
  /** The words of the notes are read, so a mistake can be told. */
  KnewWords: {},
  PickedCopy: { id: Schema.String },
  PickedOpen: { id: Schema.String },
  PressedArrow: { step: Schema.Literals([-1, 1]) },
  Typed: { query: Schema.String },
});
export const SearchPanelEvents = UiSchema.TaggedEnum({
  Closed: {},
  Copied: { id: Schema.String },
  /** The browser did not let Pingo copy this **Note**. */
  FailedCopy: { id: Schema.String },
  Opened: { id: Schema.String },
});

const marked = <M>(h: Html.H<M>, { after, before, match }: Passage) => [
  before,
  match !== "" &&
    h.mark.class("rounded-[0.1875rem] bg-marked text-fg").children(match),
  after,
];

/**
 * One result. The highlighted one shows the passage below its first line. One
 * that only has a similar word always does, or nobody could tell why it is here.
 */
const row = <M>(
  h: Html.H<M>,
  note: LocalNote,
  query: string,
  active: boolean,
  near: boolean,
  book: NoteBook,
  atWork: boolean
) => {
  const { body, labels, title } = readable(note);
  const wanted = near ? (nearWordIn(note, query) ?? "") : query;
  const search = (line: Line) => passage(line, wanted, near);
  const byLabel = search(labels);
  const inBody = search(body);
  const place = destinationOf(book.collections, note.collection);
  // An untitled note is its own first line, if that already shows the match.
  const untitled = title.shown === "";
  const whole = untitled && !inBody.deep;
  const start = { ...passage(body, ""), match: "" };
  const inFirst = untitled
    ? { ...start, before: start.before.slice(0, FIRST_LINE) }
    : search(title);
  const first = whole ? inBody : inFirst;
  return [
    h.span
      .class(
        "flex flex-wrap items-baseline gap-x-3.5 font-medium text-[0.9375rem] text-fg leading-5.25"
      )
      .children(
        h.span
          .class(
            "min-w-[min(9rem,100%)] flex-1",
            whole && active ? "wrap-anywhere line-clamp-3" : "truncate"
          )
          .children(
            untitled && body.shown === "" ? text.emptyNote : marked(h, first)
          ),
        h.span
          .class(
            "ml-auto flex min-w-0 items-center gap-3.5 self-start font-normal text-[0.8125rem] text-soft"
          )
          .children(
            !atWork &&
              place.id !== null &&
              h.span
                .class(
                  "flex min-w-0 max-w-32 items-center gap-1.5 [&_svg]:size-3.5"
                )
                .children(
                  h.span.class(place.color).children(Icon(h, place.icon)),
                  h.span.class("truncate").children(place.name)
                ),
            note.archived && h.span.class("flex-none").children(text.archived),
            h.span.class("flex-none").children(whenOf(note.editedAt))
          )
      ),
    byLabel.match !== "" &&
      h.span
        .class(
          "mt-0.5 flex items-center gap-1.5 text-[0.8125rem] text-soft leading-5 [&_svg]:size-3.5"
        )
        .children(
          Icon(h, "label"),
          h.span.class("truncate").children(marked(h, byLabel))
        ),
    !whole &&
      (active || (near && first.match === "" && inBody.match !== "")) &&
      body.shown !== "" &&
      h.span
        .class(
          "mt-1 text-[0.9375rem] text-text leading-5.5",
          active ? "wrap-anywhere line-clamp-3" : "block truncate"
        )
        .children(marked(h, inBody)),
  ];
};

/** What only has similar words, under a heading that says so. */
const nearGroup = <M>(
  h: Html.H<M>,
  {
    asked,
    below,
    more,
    name,
    options,
  }: {
    readonly asked: string;
    /** Whether there are exact matches above. */
    readonly below: boolean;
    /** Whether there are more than these. */
    readonly more: boolean;
    /** The ID of its heading. */
    readonly name: string;
    readonly options: View.Input<M>;
  }
) =>
  h.div
    .key("near")
    .attrs({ "aria-labelledby": name, role: "group" })
    .children(
      h.p
        .id(name)
        .attr("role", "presentation")
        .class(
          "wrap-anywhere px-3 pb-1 text-[0.8125rem] text-soft",
          below ? "mt-1.5 border-line border-t pt-3" : "pt-2.5"
        )
        .children(below ? text.searchNear : text.searchOnlyNear(asked)),
      options,
      more &&
        h.p
          .attr("role", "presentation")
          .class("px-3 py-2.5 text-sm text-soft")
          .children(text.searchFirstNear(MOST_NEAR))
    );

const nothingFound = <M>(
  h: Html.H<M>,
  pingo: View.Input<M>,
  asked: string,
  hint: string
) =>
  h.div
    .class("flex flex-wrap items-center gap-4.5 px-3.5 py-4")
    .children(
      h.span.class("size-19.5 flex-none").children(pingo),
      h.div
        .class("min-w-[min(10rem,100%)] flex-1")
        .children(
          h.p
            .class("wrap-anywhere font-semibold text-fg")
            .children(text.searchNothing(asked)),
          h.p.class("text-soft").children(hint)
        )
    );

/** Brings a result into view, with the note's ID as its own. */
const ShowResult = Command.make(
  "ShowResult",
  { args: { id: Schema.String } },
  ({ id }) =>
    Effect.sync(() =>
      document
        .querySelector(`[id="${CSS.escape(id)}"]`)
        ?.scrollIntoView({ block: "nearest" })
    )
);

const knowWords = KnowWords.make().pipe(
  Command.map(() => SearchPanelMessage.KnewWords())
);

const steps: Partial<Record<string, -1 | 1>> = { ArrowDown: 1, ArrowUp: -1 };

/**
 * One search, from an empty field to a **Note** copied or opened. It matches the
 * notes this browser already has, so no query leaves it.
 */
export const SearchPanel = Html.component({
  events: SearchPanelEvents,
  message: SearchPanelMessage,
  model: Schema.Struct({
    /** What the arrows last reached. `null` is the first result. */
    active: Schema.NullOr(Schema.String),
    /** What matched when this query was typed. `null` before any note came. */
    held: Schema.NullOr(
      Schema.Struct({
        exact: Schema.Array(Schema.String),
        near: Schema.NullOr(Schema.Array(Schema.String)),
      })
    ),
    query: Schema.String,
  }),
  name: "SearchPanel",
  props: Schema.Struct({
    /** In a **Restricted Session**, which should know where it searches. */
    atWork: Schema.Boolean,
  }),
  queries: {
    book: {
      args: () => ({}),
      onChange: () => SearchPanelMessage.Changed(),
      query: LiveNotes,
    },
  },
})
  .make({
    init: ($) => $.set({ active: null, held: null, query: "" }).run(knowWords),
    update: {
      Changed: ($) => {
        const { held, query } = $.model;
        // What came first keeps the highlight when more comes.
        const isEmpty = !(held?.exact.length || held?.near?.length);
        return $.evolve({
          held: isEmpty ? hitsIn(bookOf($.queries.book), query) : held,
        }).run(knowWords);
      },
      ClickedClose: ($) => $.emit(SearchPanelEvents.Closed()),
      Copied: ($, { id, outcome }) => {
        if (outcome === "gone") {
          return $.run(StayInDialog.make().pipe(Command.asNoop));
        }
        return $.emit(
          outcome === "copied"
            ? SearchPanelEvents.Copied({ id })
            : SearchPanelEvents.FailedCopy({ id })
        );
      },
      KnewWords: ($) => {
        const { held, query } = $.model;
        const now = hitsIn(bookOf($.queries.book), query);
        // Below what is there already, so nothing moves.
        return held && now && !held.near?.length
          ? $.evolve({ held: { ...held, near: now.near } })
          : $.model;
      },
      PickedCopy: ($, { id }) =>
        // Whoever goes on typing is already writing the note again.
        $.run(
          KeepKeys.make().pipe(Command.asNoop),
          CopyBody.make({ id }).pipe(
            Command.map((outcome) => SearchPanelMessage.Copied({ id, outcome }))
          )
        ),
      PickedOpen: ($, { id }) => $.emit(SearchPanelEvents.Opened({ id })),
      PressedArrow: ($, { step }) => {
        const book = bookOf($.queries.book);
        const id = book ? stepFrom(book, $.model, step) : null;
        return id === null
          ? $.model
          : $.evolve({ active: id }).run(
              ShowResult.make({ id }).pipe(Command.asNoop)
            );
      },
      Typed: ($, { query }) =>
        query === $.model.query
          ? $.model
          : $.set({
              active: null,
              held: hitsIn(bookOf($.queries.book), query),
              query,
            }),
    },
    view: (h, model) => {
      const { atWork } = h.props;
      const book = bookOf(h.queries.book);
      const { query } = model;
      const { exact, near } = book
        ? shownFrom(book, model)
        : { exact: [], near: [] };
      const allNear = book ? (findNear(book.notes, query)?.length ?? 0) : 0;
      const chosen = book ? chosenFrom(book, model) : null;
      const list = h.id("results");
      const total = book ? find(book.notes, query).length : 0;
      const asked = query.trim();
      const missing = absence(book, text.signedOutList);
      const names = listOf((book?.collections ?? []).map(({ name }) => name));

      const option = (note: LocalNote, isNear: boolean) =>
        h.div
          .key(note.id)
          .attrs({
            "aria-selected": `${note.id === chosen}`,
            id: note.id,
            role: "option",
          })
          .class(
            "cursor-pointer rounded-[0.625rem] px-3 py-2.25 max-md:py-3",
            note.id === chosen ? "bg-control" : "hover:bg-tint"
          )
          // Leaves the cursor in the field.
          .on("mousedown", () => undefined, { preventDefault: "always" })
          // A finger has no Ctrl+Enter, so it opens as in the list, where
          // copying is one more tap.
          .on("click", ({ pointerType }) =>
            pointerType === "touch"
              ? SearchPanelMessage.PickedOpen({ id: note.id })
              : SearchPanelMessage.PickedCopy({ id: note.id })
          )
          .children(
            row(
              h,
              note,
              query,
              note.id === chosen,
              isNear,
              book as NoteBook,
              atWork
            )
          );

      return h.div.class("flex min-h-0 flex-col").children(
        h.div
          .class(
            "flex h-15 flex-none items-center gap-3 border-line border-b pr-2.5 pl-4 md:h-14.5 md:pr-4"
          )
          .children(
            h.span.class("text-soft").children(Icon(h, "search")),
            h.input
              // Uncontrolled, as every field here, so it is not the kit's.
              // See `NoteField`.
              .attrs({
                "aria-activedescendant": chosen ?? undefined,
                "aria-autocomplete": "list",
                "aria-controls": list,
                "aria-expanded": "true",
                "aria-label": text.searchNotes,
                autocapitalize: "none",
                autocomplete: "off",
                autocorrect: "off",
                // The dialog gives it the cursor, on a phone too.
                autofocus: "",
                enterkeyhint: "search",
                placeholder: text.searchField,
                role: "combobox",
                spellcheck: "false",
                type: "text",
              })
              .onMount(TakeCursor())
              .class(
                "h-full min-w-0 flex-1 bg-transparent text-fg text-lg caret-accent outline-none"
              )
              // Also inside a word that a phone keyboard still composes.
              .on("input", ({ value }) =>
                SearchPanelMessage.Typed({ query: value })
              )
              .on(
                "keydown",
                ({ alt, composing, ctrl, key, meta, repeat, shift }) => {
                  if (composing || alt || shift) {
                    return;
                  }
                  const step = steps[key];
                  if (step && !(ctrl || meta)) {
                    return SearchPanelMessage.PressedArrow({ step });
                  }
                  // A key still held from before the search opened chooses
                  // nothing.
                  if (key !== "Enter" || repeat || chosen === null) {
                    return;
                  }
                  return ctrl || meta
                    ? SearchPanelMessage.PickedOpen({ id: chosen })
                    : SearchPanelMessage.PickedCopy({ id: chosen });
                },
                { preventDefault: true }
              ),
            atWork &&
              h.span
                .class("max-w-40 truncate text-sm text-soft max-md:hidden")
                .children(names),
            h.button
              .attrs({ "aria-label": text.searchClose, type: "button" })
              .class(
                "grid size-11.5 flex-none place-items-center rounded-xl text-text md:hidden"
              )
              .on("click", SearchPanelMessage.ClickedClose())
              .children(Icon(h, "close"))
          ),
        h.div
          .class(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin]"
          )
          .children(
            missing !== undefined &&
              h.p
                .class("px-3 pt-2.5 pb-1 text-notice text-sm")
                .children(missing),
            asked === "" &&
              exact.length > 0 &&
              h.p
                .class("px-3 pt-2.5 pb-1 text-[0.8125rem] text-soft")
                .children(text.searchRecent),
            h.div
              .attrs({
                "aria-label": text.searchNotes,
                id: list,
                role: "listbox",
              })
              .children(
                exact.map((note) => option(note, false)),
                asked !== "" &&
                  total > exact.length &&
                  h.p
                    .key("more")
                    .attr("role", "presentation")
                    .class("px-3 py-2.5 text-sm text-soft")
                    .children(text.searchFirst(exact.length)),
                near.length > 0 &&
                  nearGroup(h, {
                    asked,
                    below: exact.length > 0,
                    more: allNear > near.length,
                    name: h.id("similar"),
                    options: near.map((note) => option(note, true)),
                  })
              ),
            asked !== "" &&
              exact.length === 0 &&
              near.length === 0 &&
              nothingFound(
                h,
                MovingPingo(h, h.id("nothing"), {
                  holds: "look",
                  part: "search",
                }),
                asked,
                atWork && names !== ""
                  ? text.searchOnly(names)
                  : text.searchNothingHint
              )
          ),
        h.div
          .attr("role", "status")
          .class("sr-only")
          .children(
            asked !== "" && [
              total === 0
                ? text.searchNothing(asked)
                : text.searchResults(total),
              allNear > 0 && `. ${text.searchResultsNear(allNear)}`,
            ]
          ),
        h.div
          .class(
            "flex h-11.5 flex-none items-center gap-4.5 border-line border-t px-3.5 text-sm text-soft max-md:hidden"
          )
          .children(
            chosen !== null &&
              h.button
                .attr("type", "button")
                .class("flex h-8.5 items-center gap-1.75 font-semibold text-fg")
                .on("click", SearchPanelMessage.PickedCopy({ id: chosen }))
                .children(
                  h.span
                    .attr("aria-hidden", "true")
                    .class(keyLook, "border-transparent bg-solid text-on")
                    .children("Enter"),
                  text.copyText
                ),
            chosen !== null &&
              h.button
                .attr("type", "button")
                .class("flex h-8.5 items-center gap-1.75")
                .on("click", SearchPanelMessage.PickedOpen({ id: chosen }))
                .children(
                  h.span
                    .attr("aria-hidden", "true")
                    .class(keyLook)
                    .children(`${mainKey} Enter`),
                  text.searchOpen
                ),
            h.button
              .attr("type", "button")
              .class("ml-auto flex h-8.5 items-center gap-1.75")
              .on("click", SearchPanelMessage.ClickedClose())
              .children(
                h.span
                  .attr("aria-hidden", "true")
                  .class(keyLook)
                  .children("Esc"),
                text.searchClose
              )
          )
      );
    },
  })
  .pipe(Component.provide([CopyBody.layer, KnowWords.layer, LiveNotes.layer]));
