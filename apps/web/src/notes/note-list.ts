import { PinPlace } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { View } from "effect/ui";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { FilterBar } from "#focus/filter-bar";
import { Focus } from "#focus/focus";
import { nothingInFocus } from "#focus/nothing-in-focus";
import { onScreen, orderToHold, shownNotes } from "#grid/shown-notes";
import { Icon } from "#icons";
import { MovesItems } from "#moves/move-items";
import { Moves } from "#moves/moves";
import { Pin } from "#pins/change-pins";
import { FocusGrip } from "#pins/focus-grip";
import { movingLook, sortPins } from "#pins/sort-pins";
import { AppRoute } from "#routes";
import { SearchButton } from "#search/search-button";
import { dayOf, text, timeOf } from "#text";
import { whenDrawn } from "#when-drawn";
import { missingFrom } from "./absence.ts";
import { Arrivals } from "./arrivals.ts";
import { besideIn } from "./beside.ts";
import { CopyButton } from "./copy-button.ts";
import { RetryButton } from "./device-notice.ts";
import { FRESH_FOR, freshBadge } from "./fresh-badge.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { isMenuOpen, MenuFor, moreButton, NoteMenu } from "./note-menu.ts";
import type { LocalNote } from "./note-record.ts";
import { isPending } from "./note-sync.ts";
import { preview } from "./preview.ts";

const NoteListMessage = UiSchema.TaggedEnum({
  /** Another browser wrote these. */
  Arrived: { ids: Schema.Array(Schema.String) },
  ClickedShowNew: {},
  /** They are not new anymore. */
  Met: {},
  /** At the top, or with something else in focus, nothing has to stay. */
  ReachedTop: {},
  ScrolledAway: { order: Schema.Array(Schema.String) },
  AskedMenu: { menu: MenuFor },
  ClosedMenu: {},
  /** The **Note** goes to the archive or **Trash**. */
  Leaves: { id: Schema.String },
  MovedPin: { id: Schema.String, place: PinPlace },
});

/** The cursor goes to the row that takes the place of one that leaves. */
const FocusRow = Command.make(
  "FocusRow",
  { args: { id: Schema.String }, mode: "switch" },
  ({ id }) =>
    whenDrawn(`[data-item="${CSS.escape(id)}"] a`, (link) =>
      link.focus({ preventScroll: true })
    )
);

const askedMenu = (menu: NonNullable<MenuFor>) =>
  NoteListMessage.AskedMenu({ menu });

const Meet = Command.make("MeetNotes", { mode: "switch" }, () =>
  Effect.as(Effect.sleep(FRESH_FOR), NoteListMessage.Met())
);

const Top = Html.ref("NoteListTop", "div");

const headingLook =
  "px-5.5 pt-3 pb-1 text-sm text-soft md:px-2.5 md:text-[0.8125rem]";
/** It takes the place of the margin, so the text does not move. */
const gripLook =
  "grid h-11.5 w-9 flex-none place-items-center self-center text-soft active:scale-100 data-moving:text-accent";

/** What a screen reader calls a **Note** in the list. */
const nameOf = (note: LocalNote | undefined) =>
  note?.title.trim() ||
  preview(note?.body ?? "").slice(0, 80) ||
  text.emptyNote;

const noteRow = <M>(
  h: Html.H<M>,
  note: LocalNote,
  pending: boolean,
  fresh: boolean,
  menuOpen: boolean,
  asked: (menu: NonNullable<MenuFor>) => M,
  /** Only a pinned one has it, before its text. */
  grip?: View.Input<M>,
  look?: string
) => {
  const start = preview(note.body);
  const titled = note.title.trim() !== "";
  return h.li
    .key(note.id)
    .attr("data-item", note.id)
    .class(
      // The browser skips rows out of sight. With thousands of them, whatever
      // restyles the page, such as opening a dialog, would take most of a second.
      "[contain-intrinsic-block-size:auto_5.5rem] [content-visibility:auto] md:[contain-intrinsic-block-size:auto_3.625rem]",
      "group relative flex flex-wrap items-center bg-bg pr-2 not-first:before:absolute not-first:before:inset-x-5.5 not-first:before:top-0 not-first:before:h-px not-first:before:bg-line/65",
      look
    )
    .children(
      grip,
      h.a
        .attr("href", AppRoute.ReadNote.href({ params: { id: note.id } }))
        .class(
          "-outline-offset-2 grid min-w-28 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-lg px-2.5 py-2.25 max-md:py-3 max-md:pr-1",
          grip ? "max-md:pl-0" : "max-md:pl-5.5"
        )
        .children(
          h.span
            .class(
              "col-span-2 text-[0.9375rem] text-fg leading-5 max-md:text-base max-md:leading-5.5 md:mr-8.5 md:truncate",
              titled
                ? "truncate font-bold md:font-medium"
                : "font-medium max-md:line-clamp-2"
            )
            .children(titled ? note.title : start || text.emptyNote),
          h.span
            .class(
              "truncate text-sm text-soft leading-5 max-md:col-span-2 max-md:text-[0.9375rem]"
            )
            .children(titled && start),
          h.span
            .class(
              "col-start-2 text-[0.8125rem] text-soft leading-5 max-md:col-span-2 max-md:col-start-1"
            )
            .children(
              note.state._tag === "Refused" &&
                h.b
                  .class("mr-2 font-semibold text-notice")
                  .children(text.notSaved),
              fresh && freshBadge(h),
              pending &&
                h.b
                  .class(
                    "mr-2 inline-flex items-center gap-1 align-bottom font-semibold text-notice [&_svg]:size-3.5"
                  )
                  .children(Icon(h, "clock"), text.pending),
              timeOf(note.editedAt),
              note.labels.length > 0 && ` · ${note.labels.join(", ")}`
            )
        ),
      h.div
        .class(
          // Beside the first line only, which leaves it room. The time is below.
          "ml-auto flex flex-none md:absolute md:top-1.25 md:right-1 md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100"
        )
        .children(
          moreButton(h, note.id, menuOpen, "icon", asked),
          CopyButton(h, { key: note.id, props: { id: note.id, look: "icon" } })
        )
    );
};

/**
 * Every **Note**: the pinned ones in the order set by hand, and then the others,
 * newest first. Once scrolled, it holds its order so nothing
 * moves under the reader, and counts what arrived instead.
 */
export const NoteList = Html.component({
  message: NoteListMessage,
  model: Schema.Struct({
    /** The **Notes** that just came from another browser. */
    fresh: Schema.Array(Schema.String),
    /** The order on screen while scrolled. `null` follows the notes. */
    held: Schema.NullOr(Schema.Array(Schema.String)),
    menu: MenuFor,
    moves: Schema.instanceOf(Moves),
  }),
  name: "NoteList",
  queries: {
    arrivals: {
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result)
          ? NoteListMessage.Arrived({ ids: result.value })
          : undefined,
      query: Arrivals,
    },
    book: { args: () => ({}), query: LiveNotes },
  },
  reads: {
    focus: { onChange: () => NoteListMessage.ReachedTop(), provider: Focus },
  },
})
  .make({
    init: () => ({ fresh: [], held: null, menu: null, moves: new Moves() }),
    update: {
      AskedMenu: ($, { menu }) => $.evolve({ menu }),
      ClosedMenu: ($) =>
        $.evolve({ menu: (menu) => menu && { ...menu, open: false } }),
      MovedPin: ($, { id, place }) =>
        $.run(
          Pin.make({ id, place }),
          FocusGrip.make({ id }).pipe(Command.asNoop)
        ),
      Arrived: ($, { ids }) =>
        $.evolve({ fresh: (fresh) => [...fresh, ...ids] }).run(Meet.make()),
      ClickedShowNew: ($) =>
        $.evolve({ held: null }).run(
          HtmlCommand.ScrollIntoView.make({ ref: Top }).pipe(Command.asNoop)
        ),
      Met: ($) => $.evolve({ fresh: [] }),
      ReachedTop: ($) => $.evolve({ held: null }),
      ScrolledAway: ($, { order }) => $.evolve({ held: order }),
      Leaves: ($, { id }) => {
        const shown = onScreen(
          shownNotes(bookOf($.queries.book), $.model.held, $.reads.focus)
        ).map((note) => note.id);
        const next = besideIn(shown, id, () => true);
        return next === undefined
          ? $.model
          : $.run(FocusRow.make({ id: next }).pipe(Command.asNoop));
      },
    },
    view: (h, { fresh, held, menu, moves }) => {
      const book = bookOf(h.queries.book);
      const { focus } = h.reads;
      const showing = shownNotes(book, held, focus);
      const { arrived, notes: shown, pinned } = showing;
      const total = shown.length + pinned.length + arrived;
      const connection = book?.connection ?? "connecting";
      const missing = book && missingFrom(book);

      const days: { day: string; notes: LocalNote[] }[] = [];
      for (const note of shown) {
        const day = dayOf(note.editedAt);
        const last = days.at(-1);
        if (last?.day === day) {
          last.notes.push(note);
        } else {
          days.push({ day, notes: [note] });
        }
      }

      return h.nav
        .attr("aria-label", text.notes)
        .class("relative flex min-h-0 flex-1 flex-col")
        .children(
          h.header
            .class(
              "@container flex h-15 flex-none items-center gap-3 pr-2.5 pl-5.5 md:h-13 md:px-5"
            )
            .children(
              h.h1
                .class("font-bold text-fg text-xl md:font-semibold md:text-lg")
                .children(text.notes),
              h.span
                // Large text on a small phone needs the room for the buttons.
                .class(
                  "ml-auto text-[0.8125rem] text-soft @max-[14rem]:sr-only"
                )
                .children(
                  connection === "lost" &&
                    (book?.limited ? text.limitedBriefly : text.reconnecting),
                  connection === "connecting" && text.connecting,
                  connection === "live" && total > 0 && text.noteCount(total)
                ),
              h.div
                .class("flex-none @max-[14rem]:ml-auto")
                .children(SearchButton(h, {})),
              h.a
                .attrs({
                  "aria-label": text.close,
                  href: AppRoute.Capture.href(),
                })
                .class(
                  "press grid size-11.5 flex-none place-items-center rounded-xl text-text"
                )
                .children(Icon(h, "close"))
            ),
          h.div.class("flex-none").children(FilterBar(h, {})),
          h.div
            // Another focus starts at the top, and is no movement of its rows.
            .key(focus ? `only-${Object.values(focus)}` : "everything")
            .class(
              "relative min-h-0 flex-1 overflow-y-auto pb-6 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:px-2.5"
            )
            .on("scroll", ({ top }) => {
              if (top > 0 && held === null) {
                return NoteListMessage.ScrolledAway({
                  order: orderToHold(book, focus),
                });
              }
              if (top <= 0 && held !== null) {
                return NoteListMessage.ReachedTop();
              }
            })
            .children(
              h.div.ref(Top).onMount(
                MovesItems({
                  moves,
                  turn: moves.show({ book, focus, room: null, shown: showing }),
                })
              ),
              missing !== undefined &&
                h.div
                  .class(
                    "mx-5.5 my-2 grid justify-items-start gap-3 rounded-xl bg-panel p-4 md:mx-2.5"
                  )
                  .children(
                    h.p.attr("role", "status").children(missing),
                    connection !== "signedOut" && RetryButton(h, {})
                  ),
              book?.complete &&
                shown.length + pinned.length === 0 &&
                h.div
                  .class("px-5.5 py-6 md:px-2.5")
                  .children(
                    focus && nothingInFocus(h, book, focus),
                    focus === null && [
                      h.p.class("font-semibold text-fg").children(text.noNotes),
                      h.p.class("text-soft").children(text.emptyListHint),
                    ]
                  ),
              pinned.length > 0 &&
                h.section.key("pinned").children(
                  h.h2.class(headingLook).children(text.pinned),
                  sortPins(
                    h,
                    {
                      across: 1,
                      disabled: pinned.length < 2,
                      ids: pinned.map(({ id }) => id),
                      moved: (pin) => NoteListMessage.MovedPin(pin),
                      nameOf: (id) => nameOf(book?.notes.get(id)),
                    },
                    (sortable, { grip }) =>
                      sortable.root(h.div).children(
                        sortable.list({ element: h.ul, id: "0" }).children(
                          pinned.map((note) =>
                            sortable.item({
                              element: noteRow(
                                h,
                                note,
                                book !== undefined && isPending(book, note),
                                fresh.includes(note.id),
                                isMenuOpen(menu, note.id),
                                askedMenu,
                                grip(note.id, gripLook),
                                `${movingLook.any} ${movingLook.vertical}`
                              ),
                              id: note.id,
                            })
                          )
                        )
                      )
                  )
                ),
              days.map(({ day, notes }) =>
                h.section
                  .key(day)
                  .children(
                    h.h2.class(headingLook).children(day),
                    h.ul(
                      notes.map((note) =>
                        h.lazy(
                          noteRow<typeof NoteListMessage.Type>,
                          note,
                          book !== undefined && isPending(book, note),
                          fresh.includes(note.id),
                          isMenuOpen(menu, note.id),
                          askedMenu
                        )
                      )
                    )
                  )
              )
            ),
          arrived > 0 &&
            h.button
              .attr("type", "button")
              .class(
                "-translate-x-1/2 absolute top-15 left-1/2 min-h-10 rounded-full border border-toast-line bg-toast px-4 text-fg text-sm transition-[opacity,scale] duration-swap ease-out starting:opacity-0"
              )
              .on("click", NoteListMessage.ClickedShowNew())
              .children(text.newNotes(arrived)),
          menu &&
            NoteMenu(h, {
              onEmit: {
                Closed: () => NoteListMessage.ClosedMenu(),
                Leaves: ({ id }) => NoteListMessage.Leaves({ id }),
              },
              props: { atWork: false, menu, reading: false },
            })
        );
    },
  })
  .pipe(Component.provide([Arrivals.layer, LiveNotes.layer, Pin.layer]));
