import { Effect, Schema, Stream } from "effect";
import { Command, Component, Mount, Router, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { FilterBar } from "#focus/filter-bar";
import type { FocusOn } from "#focus/focus";
import { Focus, isInFocus } from "#focus/focus";
import { nothingInFocus } from "#focus/nothing-in-focus";
import { missingFrom } from "#notes/absence";
import { besideIn } from "#notes/beside";
import { CopyBody } from "#notes/copy-body";
import { CopyNotice, copyNotice } from "#notes/copy-notice";
import { destinationOf } from "#notes/destination";
import { RetryButton } from "#notes/device-notice";
import { bookOf, LiveNotes } from "#notes/live-notes";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { isPending, NoteSync } from "#notes/note-sync";
import { isEmpty } from "#notes/start-note";
import { visibilityOf, visibilityWords } from "#notes/visibility";
import { AppRoute } from "#routes";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { whenDrawn } from "#when-drawn";
import { ArrangeRest } from "./arrange-rest.ts";
import { EmptyGrid } from "./empty-grid.ts";
import type { Card } from "./layout.ts";
import { Layout } from "./layout.ts";
import type { Measured } from "./measure-room.ts";
import { MeasureRoom } from "./measure-room.ts";
import { isMoveKey, MOVE_KEYS, neighbour } from "./neighbour.ts";
import { noteCard } from "./note-card.ts";
import { GAP, LINE } from "./shape.ts";
import { shownNotes } from "./shown-notes.ts";

/** Scrolling this many lines draws the next cards. */
const STEP = 12;

const Size = Schema.declare((size): size is Measured => size !== undefined);

const NoteGridMessage = UiSchema.TaggedEnum({
  ArrangedRest: {},
  BroughtUp: { id: Schema.String, there: Schema.Boolean },
  /** Something opened over the grid, or closed and showed it again. */
  ChangedCover: {
    /** What was open before, if anything. The cursor may come back from it. */
    left: Schema.NullOr(Schema.String),
  },
  /** Something else is in focus, so nothing on screen has to stay. */
  ChangedFocus: {},
  ClickedShowNew: {},
  Copied: {},
  FailedCopy: { id: Schema.String },
  Focused: { id: Schema.String },
  LeftFocus: {},
  Measured: { size: Size },
  PressedCopy: {},
  PressedMove: { key: Schema.Literals(MOVE_KEYS) },
  Scrolled: { scrolled: Schema.Boolean, top: Schema.Number },
  /** The **Note** goes to **Trash**, or just went there. */
  ThrewAway: { id: Schema.String },
});

const Navigation = Router.navigable(AppRoute);
const Top = Html.ref("NoteGridTop", "div");

const cardAt = (id: string) => `[data-card="${CSS.escape(id)}"]`;

/** Puts the cursor on a card, and brings it in sight if it is out of it. */
const FocusCard = Command.make(
  "FocusCard",
  { args: { id: Schema.String, whole: Schema.Boolean }, mode: "switch" },
  ({ id, whole }) =>
    whenDrawn(cardAt(id), (link) => {
      link.focus({ preventScroll: true });
      const card = link.closest("li");
      const seen = link.closest("[data-grid]")?.getBoundingClientRect();
      const box = card?.getBoundingClientRect();
      const partly =
        box && seen && box.bottom > seen.top && box.top < seen.bottom;
      // Coming back to a card moves nothing if any of it is still there.
      if (whole || !partly) {
        card?.scrollIntoView({ block: "nearest" });
      }
    })
);

/** Goes to a **Note** that was just written, once it counts as one. */
class BringUp extends Command.Service<BringUp>()("grid/BringUp", {
  args: { id: Schema.String },
  /** Whether there is such a note. Nothing was written, or it is gone. */
  success: Schema.Boolean,
}) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => ({ id }) => {
      if (isEmpty(sync.current().notes.get(id))) {
        return Effect.succeed(false);
      }
      sync.flush(id);
      return sync.changes.pipe(
        Stream.filter(({ notes }) => notes.get(id)?.draft === false),
        Stream.runHead,
        Effect.timeoutOption("2 seconds"),
        Effect.map((answer) => answer._tag === "Some")
      );
    })
  );
}

/** Keeps in sight what was there before the grid got another size. */
const ShowAgain = Command.make(
  "ShowAgain",
  { args: { id: Schema.String }, mode: "switch" },
  ({ id }) =>
    whenDrawn(cardAt(id), (link) =>
      link.closest("li")?.scrollIntoView({ block: "start" })
    )
);

/** Whether the keys for copying would copy something the person selected. */
const hasSelection = () => (getSelection()?.toString() ?? "") !== "";

const stepOf = (line: number) => Math.floor(line / STEP) * STEP;

interface Seen {
  readonly size: Measured | null;
  readonly top: number;
}

/** How many lines show at a time. As many are drawn above and below them. */
const linesIn = ({ size }: Seen) => (size ? size.height / LINE : 0);
const lastLine = (seen: Seen) => seen.top + STEP + 2 * linesIn(seen);

/** The cards near what shows, and the one at `reach`. */
const drawnFrom = (cards: readonly Card[], seen: Seen, reach = -1) => {
  const first = seen.top - linesIn(seen);
  const last = lastLine(seen);
  return cards.filter(
    ({ index, lines, top }) =>
      index === reach || (top + lines >= first && top <= last)
  );
};

/** The notes on screen, to keep them there. */
const orderOf = (
  book: NoteBook | undefined,
  held: readonly string[] | null,
  focus: FocusOn
): readonly string[] =>
  held ?? shownNotes(book, null, focus).notes.map(({ id }) => id);

const isShown = (book: NoteBook | undefined, focus: FocusOn, id: string) => {
  const note = book?.notes.get(id);
  return note !== undefined && isInFocus(focus, note);
};

/** What just opened, if it is a **Note** that nobody wrote yet. */
const freshIn = (book: NoteBook | undefined, over: string | null) =>
  over !== null && (book?.notes.get(over)?.draft ?? true) ? over : null;

/** The cursor leaves a card that goes to **Trash** for the one beside it. */
const moveOn = (
  book: NoteBook | undefined,
  order: readonly string[],
  id: string,
  focus: FocusOn
) => {
  const next = besideIn(order, id, (other) => isShown(book, focus, other));
  return next === undefined
    ? { commands: [], model: { current: null, focused: false } }
    : {
        commands: [
          FocusCard.make({ id: next, whole: true }).pipe(Command.asNoop),
        ],
        model: { current: next, focused: true, held: order, moving: true },
      };
};

/** Says where a **Note** is that the grid does not show now. */
const keptWords = (book: NoteBook | undefined, { collection }: LocalNote) =>
  text.keptIn(
    collection === null
      ? null
      : destinationOf(book?.collections ?? [], collection).name
  );

const focused = (id: string) => NoteGridMessage.Focused({ id });
const threwAway = ({ id }: { readonly id: string }) =>
  NoteGridMessage.ThrewAway({ id });

/**
 * Every **Note** as a card, newest first. Once someone scrolls, points the
 * keyboard at a card or has something open over it, the cards stay where they
 * are, and a counter offers what arrived.
 */
export const NoteGrid = Html.component({
  message: NoteGridMessage,
  model: Schema.Struct({
    /** The card that has the cursor, or had it last. */
    current: Schema.NullOr(Schema.String),
    /** The **Note** that is being written over the grid for the first time. */
    fresh: Schema.NullOr(Schema.String),
    focused: Schema.Boolean,
    /** The order on screen while it may not change. */
    held: Schema.NullOr(Schema.Array(Schema.String)),
    layout: Schema.instanceOf(Layout),
    /** Whether the cursor is on its way to `current` from a card that goes. */
    moving: Schema.Boolean,
    /** Grows when the height of everything becomes known. */
    rest: Schema.Number,
    /** Whether the first line is out of sight. */
    scrolled: Schema.Boolean,
    size: Schema.NullOr(Size),
    /** The line at the top of what shows, in steps. */
    top: Schema.Number,
  }),
  name: "NoteGrid",
  props: Schema.Struct({
    /** What is open over the grid: the ID of a **Note**, or another name. */
    over: Schema.NullOr(Schema.String),
    /** In a **Restricted Session**, which only reads and copies. */
    readOnly: Schema.Boolean,
    searching: Schema.Boolean,
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
  reads: {
    focus: {
      onChange: () => NoteGridMessage.ChangedFocus(),
      provider: Focus,
    },
  },
})
  .make({
    init: () => ({
      current: null,
      focused: false,
      fresh: null,
      held: null,
      layout: new Layout(),
      moving: false,
      rest: 0,
      scrolled: false,
      size: null,
      top: 0,
    }),
    onPropsChange: ({ over, searching }, before) =>
      over === before.over && searching === before.searching
        ? undefined
        : NoteGridMessage.ChangedCover({
            left: before.over,
          }),
    update: {
      ArrangedRest: ($) => $.evolve({ rest: (rest) => rest + 1 }),
      BroughtUp: ($, { id, there: exists }) => {
        const note = exists ? bookOf($.queries.book)?.notes.get(id) : undefined;
        const there = note !== undefined && isInFocus($.reads.focus, note);
        const back = there ? id : $.model.current;
        const next = $.evolve({
          current: back,
          focused: back !== null,
          held: there ? null : $.model.held,
          top: there ? 0 : $.model.top,
        });
        // A new one is not among these, so the grid cannot show that it is safe.
        const told =
          note && !there && id === $.model.fresh
            ? next.send(
                Toast,
                toast.Said({
                  mood: "glad",
                  words: keptWords(bookOf($.queries.book), note),
                })
              )
            : next;
        return back === null
          ? told
          : told.run(
              FocusCard.make({ id: back, whole: there }).pipe(Command.asNoop)
            );
      },
      ChangedCover: ($, { left }) => {
        const { over, searching } = $.props;
        const { current, focused: here, held, layout, scrolled } = $.model;
        const { focus } = $.reads;
        const book = bookOf($.queries.book);
        const order = orderOf(book, held, focus);
        if (over !== null || searching) {
          // What was just written here is no news to announce later.
          const written =
            left !== null &&
            book?.notes.get(left)?.draft === false &&
            !order.includes(left);
          return $.evolve({
            fresh: freshIn(book, over),
            held: written ? [left, ...order] : order,
          });
        }
        const { arrived, notes } = shownNotes(book, held, focus);
        // Thrown away while it was open, or moved out of what is in focus.
        const leaves = left !== null && !isShown(book, focus, left);
        if (leaves && order.includes(left)) {
          const { commands, model } = moveOn(book, order, left, focus);
          return $.evolve(model).run(...commands);
        }
        if (left !== null && !order.includes(left)) {
          return $.run(
            BringUp.make({ id: left }).pipe(
              Command.map((there) =>
                NoteGridMessage.BroughtUp({ id: left, there })
              )
            )
          );
        }
        const drawn = drawnFrom(layout.cards, $.model).some(
          ({ id }) => id === left
        );
        const back = drawn
          ? left
          : (notes.find(({ id }) => id === current)?.id ?? null);
        if (left !== null && back !== null) {
          return $.evolve({ current: back, focused: true }).run(
            FocusCard.make({ id: back, whole: false }).pipe(Command.asNoop)
          );
        }
        return here || scrolled || arrived > 0
          ? $.model
          : $.evolve({ held: null });
      },
      ChangedFocus: ($) => {
        const { over, searching } = $.props;
        const covered = over !== null || searching;
        return $.evolve({
          current: null,
          focused: false,
          held: covered
            ? orderOf(bookOf($.queries.book), null, $.reads.focus)
            : null,
          top: 0,
        }).run(
          HtmlCommand.ScrollIntoView.make({ ref: Top }).pipe(Command.asNoop)
        );
      },
      ClickedShowNew: ($) => {
        const { notes } = shownNotes(
          bookOf($.queries.book),
          null,
          $.reads.focus
        );
        const first = notes[0]?.id;
        const next = $.evolve({ held: null, top: 0 }).run(
          HtmlCommand.ScrollIntoView.make({ ref: Top }).pipe(Command.asNoop)
        );
        return first
          ? next.run(
              FocusCard.make({ id: first, whole: true }).pipe(Command.asNoop)
            )
          : next;
      },
      Copied: ($) =>
        $.send(CopyNotice, copyNotice.Copied()).send(
          Toast,
          toast.Said({ mood: "wink", words: text.copied })
        ),
      FailedCopy: ($, { id }) =>
        $.send(CopyNotice, copyNotice.FailedCopy({ id }))
          .send(Toast, toast.Withdrawn())
          .run(
            Navigation.ReadNote.push({ params: { id } }).pipe(Command.asNoop)
          ),
      Focused: ($, { id }) =>
        $.evolve({
          current: id,
          focused: true,
          held: (held) => orderOf(bookOf($.queries.book), held, $.reads.focus),
          moving: false,
        }),
      LeftFocus: ($) => {
        if ($.model.moving) {
          // The card it was on is gone. The next one has it in a moment.
          return $.model;
        }
        const busy =
          $.model.scrolled || $.props.searching || $.props.over !== null;
        return $.evolve({
          focused: false,
          held: (held) => (busy ? held : null),
        });
      },
      Measured: ($, { size }) => {
        const { held, layout, scrolled, size: before } = $.model;
        const next = $.evolve({ size });
        const first = layout.cards.find(({ top }) => top >= $.model.top);
        if (!(before && scrolled && first) || before.room === size.room) {
          return next;
        }
        // Another width puts every card on another line.
        const { notes } = shownNotes(
          bookOf($.queries.book),
          held,
          $.reads.focus
        );
        const { cards } = layout.arrange(notes, size.room, {
          reach: first.index,
          still: held !== null,
          until: 0,
        });
        return $.evolve({
          size,
          top: stepOf(cards[first.index]?.top ?? 0),
        }).run(ShowAgain.make({ id: first.id }).pipe(Command.asNoop));
      },
      PressedCopy: ($) => {
        const { current: id } = $.model;
        return id === null
          ? $.model
          : $.run(
              CopyBody.make({ id }).pipe(
                Command.map((outcome) =>
                  outcome === "copied"
                    ? NoteGridMessage.Copied()
                    : NoteGridMessage.FailedCopy({ id })
                )
              )
            );
      },
      PressedMove: ($, { key }) => {
        const { current, held, layout } = $.model;
        const { notes } = shownNotes(
          bookOf($.queries.book),
          held,
          $.reads.focus
        );
        const from = notes.findIndex(({ id }) => id === current);
        const to = notes[neighbour(layout.cards, from, key, notes.length)]?.id;
        return to === undefined
          ? $.model
          : $.evolve({ current: to }).run(
              FocusCard.make({ id: to, whole: true }).pipe(Command.asNoop)
            );
      },
      Scrolled: ($, { scrolled, top }) =>
        $.evolve({
          held: (held) =>
            scrolled || $.model.focused
              ? orderOf(bookOf($.queries.book), held, $.reads.focus)
              : null,
          scrolled,
          top,
        }),
      ThrewAway: ($, { id }) => {
        const book = bookOf($.queries.book);
        const { focus } = $.reads;
        const { commands, model } = moveOn(
          book,
          orderOf(book, $.model.held, focus),
          id,
          focus
        );
        return $.evolve(model).run(...commands);
      },
    },
    view: (h, model) => {
      const { current, held, layout, size } = model;
      const { over, readOnly } = h.props;
      const { focus } = h.reads;
      const book = bookOf(h.queries.book);
      const { arrived, notes } = shownNotes(book, held, focus);
      const connection = book?.connection ?? "connecting";
      const missing = book && missingFrom(book);
      const reach = current ? notes.findIndex(({ id }) => id === current) : -1;
      const all =
        size &&
        layout.arrange(notes, size.room, {
          reach,
          still: held !== null,
          until: lastLine(model),
        });
      const cards = all
        ? drawnFrom(all.cards, model, reach).flatMap((card) => {
            const note = notes[card.index];
            return note ? [{ card, note }] : [];
          })
        : [];

      return h.nav
        .attr("aria-label", text.notes)
        .class("relative flex min-h-0 flex-1 flex-col")
        .on("focusout", ({ within }) =>
          within ? undefined : NoteGridMessage.LeftFocus()
        )
        .children(
          h.header
            .class(
              "flex min-h-12 flex-none flex-wrap items-center gap-x-3 px-6 max-md:px-4"
            )
            .children(
              h.h2.class("font-semibold text-fg text-lg").children(text.notes),
              h.span
                .class("text-[0.8125rem] text-soft")
                .children(
                  connection === "lost" &&
                    (book?.limited ? text.limitedBriefly : text.reconnecting),
                  connection === "connecting" && text.connecting,
                  connection === "live" &&
                    notes.length > 0 &&
                    text.noteCount(notes.length + arrived)
                ),
              FilterBar(h, {})
            ),
          h.div
            .attr("data-grid", "")
            .class(
              "relative min-h-0 flex-1 overflow-y-auto px-6 pb-6 [overflow-anchor:none] [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] max-md:px-4"
            )
            .on("scroll", ({ top }) => {
              if (!size) {
                return;
              }
              const step = stepOf(top / size.rem / LINE);
              const scrolled = top > 0;
              return step === model.top && scrolled === model.scrolled
                ? undefined
                : NoteGridMessage.Scrolled({ scrolled, top: step });
            })
            .onMount(
              MeasureRoom().pipe(
                Mount.map((measured) =>
                  NoteGridMessage.Measured({ size: measured })
                )
              )
            )
            .children(
              h.div.ref(Top).class("-mb-4 h-4"),
              missing !== undefined &&
                h.div
                  .class(
                    "mb-4 flex max-w-160 flex-wrap items-center gap-3 rounded-xl bg-panel p-4"
                  )
                  .children(
                    h.p
                      .attr("role", "status")
                      .class("min-w-50 flex-1")
                      .children(missing),
                    connection !== "signedOut" && RetryButton(h, {})
                  ),
              book?.complete &&
                notes.length === 0 &&
                (focus === null
                  ? EmptyGrid(
                      h,
                      readOnly
                        ? book.collections.map(({ name }) => name)
                        : null,
                      h.id("flight")
                    )
                  : nothingInFocus(h, book, focus)),
              book &&
                all &&
                notes.length > 0 &&
                h.ul
                  .class("relative")
                  .style({ height: `${all.lines * LINE - GAP}rem` })
                  .on(
                    "keydown",
                    (event) => {
                      const { alt, ctrl, key, meta, shift } = event;
                      if (
                        ctrl !== meta &&
                        !(alt || shift) &&
                        key.toLowerCase() === "c" &&
                        !hasSelection()
                      ) {
                        return NoteGridMessage.PressedCopy();
                      }
                      return isMoveKey(key) && !(alt || ctrl || meta || shift)
                        ? NoteGridMessage.PressedMove({ key })
                        : undefined;
                    },
                    { preventDefault: true }
                  )
                  .onMount(
                    ArrangeRest({ complete: all.complete, layout }).pipe(
                      Mount.map(() => NoteGridMessage.ArrangedRest())
                    )
                  )
                  .children(
                    cards.map(({ card, note }) => {
                      const place = destinationOf(
                        book.collections,
                        note.collection
                      );
                      return h.lazy(
                        noteCard<typeof NoteGridMessage.Type>,
                        note,
                        card,
                        size.room.column,
                        notes.length,
                        readOnly,
                        isPending(book, note),
                        note.collection === null ? undefined : place.name,
                        place.icon,
                        place.color,
                        readOnly
                          ? undefined
                          : visibilityWords[visibilityOf(book, note, null)],
                        focused,
                        threwAway
                      );
                    })
                  )
            ),
          h.div
            .attr("role", "status")
            .class(
              "absolute inset-x-0 top-12 z-2 flex justify-center empty:hidden"
            )
            .children(
              arrived > 0 &&
                over === null &&
                h.button
                  .attr("type", "button")
                  .class(
                    "min-h-10 rounded-full border border-toast-line bg-toast px-4 font-semibold text-fg text-sm"
                  )
                  .on("click", NoteGridMessage.ClickedShowNew())
                  .children(text.newNotes(arrived))
            )
        );
    },
  })
  .pipe(Component.provide([BringUp.layer, CopyBody.layer, LiveNotes.layer]));
