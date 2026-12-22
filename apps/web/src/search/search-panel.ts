import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Autocomplete } from "effect/ui/kit";
import { Icon } from "#icons";
import { CopyBody } from "#notes/copy-body";
import { destinationOf } from "#notes/destination";
import { LiveNotes } from "#notes/live-notes";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { PingoFace } from "#pingo";
import { listOf, text, whenOf } from "#text";
import type { Passage } from "./find.ts";
import { find, passage, readable } from "./find.ts";
import { keyLook, mainKey } from "./search-button.ts";

/** An empty search is not a second list of notes. */
const RECENT = 6;
/** Nobody reads further. Another word finds the rest. */
const MOST = 50;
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
  Highlighted: { id: Schema.NullOr(Schema.String) },
  PickedCopy: { id: Schema.String },
  PickedOpen: { id: Schema.String },
  Typed: { query: Schema.String },
});
export const SearchPanelEvents = UiSchema.TaggedEnum({
  Closed: {},
  Copied: {},
  /** The browser did not let Pingo copy this **Note**. */
  FailedCopy: { id: Schema.String },
  Opened: { id: Schema.String },
});

const bookOf = (result: AsyncResult.AsyncResult<NoteBook, unknown>) =>
  AsyncResult.match(result, {
    onFailure: () => undefined,
    onInitial: () => undefined,
    onSuccess: ({ value }) => value,
  });

const mostFor = (query: string) => (query.trim() === "" ? RECENT : MOST);

const hitsIn = (book: NoteBook | undefined, query: string) =>
  book
    ? find(book.notes, query)
        .slice(0, mostFor(query))
        .map(({ id }) => id)
    : null;

/**
 * The results on screen. They keep the order they had when the query was typed,
 * so what arrives goes below and nothing moves under the highlight. A **Note**
 * that is no longer here is out at once.
 */
const shownFrom = (book: NoteBook, query: string, held: readonly string[]) => {
  const known = new Set(held);
  return [
    ...held.flatMap((id) => book.notes.get(id) ?? []),
    ...find(book.notes, query).filter(({ id }) => !known.has(id)),
  ].slice(0, Math.max(held.length, mostFor(query)));
};

const marked = <M>(h: Html.H<M>, { after, before, match }: Passage) => [
  before,
  match !== "" &&
    h.mark.class("rounded-[0.1875rem] bg-accent/26 text-fg").children(match),
  after,
];

/** One result. Only the highlighted one shows the passage below its first line. */
const row = <M>(
  h: Html.H<M>,
  note: LocalNote,
  query: string,
  active: boolean,
  book: NoteBook,
  readOnly: boolean
) => {
  const { body, title } = readable(note);
  const inBody = passage(body, query);
  const place = destinationOf(book.collections, note.collection);
  // An untitled note is its own first line, if that already shows the match.
  const whole = title === "" && !inBody.deep;
  const first = whole
    ? inBody
    : passage(title || body.slice(0, FIRST_LINE), title ? query : "");
  return [
    h.span
      .class(
        "flex items-baseline gap-3.5 font-medium text-[0.9375rem] text-fg leading-5.25"
      )
      .children(
        h.span
          .class(
            "min-w-0",
            whole && active ? "wrap-anywhere line-clamp-3" : "truncate"
          )
          .children(title || body ? marked(h, first) : text.emptyNote),
        h.span
          .class(
            "ml-auto flex flex-none items-center gap-3.5 self-start font-normal text-[0.8125rem] text-soft"
          )
          .children(
            !readOnly &&
              place.id !== null &&
              h.span
                .class("flex max-w-32 items-center gap-1.5 [&_svg]:size-3.5")
                .children(
                  h.span.class(place.color).children(Icon(h, place.icon)),
                  h.span.class("truncate").children(place.name)
                ),
            whenOf(note.editedAt)
          )
      ),
    !whole &&
      active &&
      body !== "" &&
      h.span
        .class(
          "wrap-anywhere mt-1 line-clamp-3 text-[0.9375rem] text-text leading-5.5"
        )
        .children(marked(h, inBody)),
  ];
};

/** What the results do not cover yet, or `undefined`. */
const absence = (book: NoteBook | undefined) => {
  if (book?.complete) {
    return;
  }
  switch (book?.connection) {
    case "lost":
      return `${text.offline} ${text.offlineList}`;
    case "signedOut":
      return text.signedOutList;
    default:
      return text.connecting;
  }
};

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
    held: Schema.NullOr(Schema.Array(Schema.String)),
    query: Schema.String,
  }),
  name: "SearchPanel",
  props: Schema.Struct({
    /** In a **Restricted Session**, which should know where it searches. */
    readOnly: Schema.Boolean,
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
    init: () => ({ active: null, held: null, query: "" }),
    update: {
      Changed: ($) =>
        $.model.held === null
          ? $.evolve({ held: hitsIn(bookOf($.queries.book), $.model.query) })
          : $.model,
      ClickedClose: ($) => $.emit(SearchPanelEvents.Closed()),
      Copied: ($, { id, outcome }) => {
        if (outcome === "gone") {
          return $.model;
        }
        return $.emit(
          outcome === "copied"
            ? SearchPanelEvents.Copied()
            : SearchPanelEvents.FailedCopy({ id })
        );
      },
      Highlighted: ($, { id }) => $.evolve({ active: id }),
      PickedCopy: ($, { id }) =>
        $.run(
          CopyBody.make({ id }).pipe(
            Command.map((outcome) => SearchPanelMessage.Copied({ id, outcome }))
          )
        ),
      PickedOpen: ($, { id }) => $.emit(SearchPanelEvents.Opened({ id })),
      Typed: ($, { query }) =>
        query === $.model.query
          ? $.model
          : $.set({
              active: null,
              held: hitsIn(bookOf($.queries.book), query),
              query,
            }),
    },
    view: (h, { active, held, query }) => {
      const { readOnly } = h.props;
      const book = bookOf(h.queries.book);
      const shown = book ? shownFrom(book, query, held ?? []) : [];
      const here = new Set(shown.map(({ id }) => id));
      const total = book ? find(book.notes, query).length : 0;
      const asked = query.trim();
      const missing = absence(book);
      const names = listOf((book?.collections ?? []).map(({ name }) => name));

      // When the highlighted note leaves, its place stays taken, out of sight.
      // The highlight would otherwise pass to a note nobody chose, and an Enter
      // on its way would copy that one.
      const expected = active ?? held?.[0];
      const items = (held ?? [])
        .filter((id) => here.has(id) || id === expected)
        .concat(shown.map(({ id }) => id).filter((id) => !held?.includes(id)))
        .map((id) => ({ disabled: !here.has(id), label: id, value: id }));

      return Autocomplete(h, {
        onEmit: {
          Highlighted: ({ value }) =>
            SearchPanelMessage.Highlighted({ id: value }),
          RequestedClose: () => undefined,
          RequestedOpen: () => undefined,
          Settled: () => undefined,
          Updated: ({ reason, value }) =>
            reason === "input-change" || reason === "input-clear"
              ? SearchPanelMessage.Typed({ query: value })
              : undefined,
        },
        props: {
          autoHighlight: "always",
          filter: "none",
          // A resting pointer must not choose what Enter copies.
          highlightItemOnHover: false,
          inline: true,
          items,
          open: false,
          value: query,
        },
        view: (list) => {
          const chosen =
            list.highlighted !== null && here.has(list.highlighted)
              ? list.highlighted
              : null;
          return h.div.class("flex min-h-0 flex-col").children(
            h.div
              .class(
                "flex h-15 flex-none items-center gap-3 border-line border-b pr-2.5 pl-4 md:h-14.5 md:pr-4"
              )
              .children(
                h.span.class("text-soft").children(Icon(h, "search")),
                list
                  .input(
                    h.input
                      .attrs({
                        "aria-label": text.searchNotes,
                        // The dialog gives it the cursor, on a phone too.
                        autofocus: "",
                        enterkeyhint: "search",
                        placeholder: text.searchField,
                        type: "text",
                      })
                      .class(
                        "h-full min-w-0 flex-1 bg-transparent text-fg text-lg caret-accent outline-none"
                      )
                      // A phone keyboard composes whole words, and the kit
                      // waits for the end of each.
                      .on("input", ({ composing, value }) =>
                        composing
                          ? SearchPanelMessage.Typed({ query: value })
                          : undefined
                      )
                      .on(
                        "keydown",
                        ({
                          alt,
                          composing,
                          ctrl,
                          key,
                          meta,
                          repeat,
                          shift,
                        }) => {
                          // A key still held from before the search opened, or
                          // one that ends a composition, chooses nothing.
                          if (
                            key !== "Enter" ||
                            composing ||
                            repeat ||
                            alt ||
                            shift ||
                            chosen === null
                          ) {
                            return;
                          }
                          return ctrl || meta
                            ? SearchPanelMessage.PickedOpen({ id: chosen })
                            : SearchPanelMessage.PickedCopy({ id: chosen });
                        },
                        { preventDefault: true }
                      )
                  )
                  .attr("aria-activedescendant", chosen ?? undefined),
                readOnly &&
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
                  shown.length > 0 &&
                  h.p
                    .class("px-3 pt-2.5 pb-1 text-[0.8125rem] text-soft")
                    .children(text.searchRecent),
                list.list(h.div.attr("aria-label", text.searchNotes)).children(
                  shown.map((note) =>
                    list
                      .item({
                        element: h.div.class(
                          "cursor-pointer rounded-[0.625rem] px-3 py-2.25 max-md:py-3",
                          note.id === chosen ? "bg-control" : "hover:bg-tint"
                        ),
                        value: note.id,
                      })
                      .attrs({
                        "aria-selected": `${note.id === chosen}`,
                        id: note.id,
                      })
                      // A finger has no Ctrl+Enter, so it opens as in the
                      // list, where copying is one more tap.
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
                          book as NoteBook,
                          readOnly
                        )
                      )
                  )
                ),
                asked !== "" &&
                  total > shown.length &&
                  h.p
                    .class("px-3 py-2.5 text-sm text-soft")
                    .children(text.searchFirst(shown.length)),
                asked !== "" &&
                  shown.length === 0 &&
                  h.div
                    .class("flex items-center gap-4.5 px-3.5 py-4")
                    .children(
                      h.span
                        .class("size-19.5 flex-none")
                        .children(PingoFace(h, h.id("nothing"))),
                      h.div
                        .class("min-w-0")
                        .children(
                          h.p
                            .class("wrap-anywhere font-semibold text-fg")
                            .children(text.searchNothing(asked)),
                          h.p
                            .class("text-soft")
                            .children(
                              readOnly && names !== ""
                                ? text.searchOnly(names)
                                : text.searchNothingHint
                            )
                        )
                    )
              ),
            list
              .status(h.div.class("sr-only"))
              .children(
                asked !== "" &&
                  (total === 0
                    ? text.searchNothing(asked)
                    : text.searchResults(total))
              ),
            h.div
              .class(
                "flex h-11.5 flex-none items-center gap-4.5 border-line border-t px-3.5 text-sm text-soft max-md:hidden"
              )
              .children(
                chosen !== null &&
                  h.button
                    .attr("type", "button")
                    .class(
                      "flex h-8.5 items-center gap-1.75 font-semibold text-fg"
                    )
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
      });
    },
  })
  .pipe(Component.provide([CopyBody.layer, LiveNotes.layer]));
