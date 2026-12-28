import { PinPlace } from "@pingo/domain";
import { Effect, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Mount, Router, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { flyPlane, middleOf } from "#flight";
import { FilterBar } from "#focus/filter-bar";
import type { FocusOn } from "#focus/focus";
import { Focus, isInFocus } from "#focus/focus";
import { nothingInFocus } from "#focus/nothing-in-focus";
import { usedPointer } from "#last-input";
import { MovesItems } from "#moves/move-items";
import { Moves } from "#moves/moves";
import { missingFrom } from "#notes/absence";
import { Arrivals } from "#notes/arrivals";
import { besideIn } from "#notes/beside";
import { CopyBody } from "#notes/copy-body";
import { CopyNotice, copyNotice } from "#notes/copy-notice";
import { destinationOf } from "#notes/destination";
import { RetryButton } from "#notes/device-notice";
import { FRESH_FOR } from "#notes/fresh-badge";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { isMenuOpen, MenuFor, NoteMenu } from "#notes/note-menu";
import type { LocalNote } from "#notes/note-record";
import type { NoteBook } from "#notes/note-sync";
import { isPending, NoteSync } from "#notes/note-sync";
import { PutAway, putAwayToast } from "#notes/put-away";
import { isEmpty } from "#notes/start-note";
import { visibilityOf, visibilityWords } from "#notes/visibility";
import { Pin } from "#pins/change-pins";
import { FocusGrip } from "#pins/focus-grip";
import { AppRoute } from "#routes";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { whenDrawn } from "#when-drawn";
import { ArrangeRest } from "./arrange-rest.ts";
import { EmptyGrid } from "./empty-grid.ts";
import type { Card, Room } from "./layout.ts";
import { Layout } from "./layout.ts";
import type { Measured } from "./measure-room.ts";
import { MeasureRoom } from "./measure-room.ts";
import { isMoveKey, MOVE_KEYS, NEARBY, neighbour } from "./neighbour.ts";
import type { CardEvents } from "./note-card.ts";
import { noteCard, touch } from "./note-card.ts";
import { pinnedCards } from "./pinned-cards.ts";
import { pinnedRows } from "./pinned-rows.ts";
import { GAP, LINE } from "./shape.ts";
import type { ShownNotes } from "./shown-notes.ts";
import { onScreen, orderToHold, shownNotes } from "./shown-notes.ts";

/** Scrolling this many lines draws the next cards. */
const STEP = 12;

const Size = Schema.declare((size): size is Measured => size !== undefined);

const NoteGridMessage = UiSchema.TaggedEnum({
  ArrangedRest: {},
  /** Another browser wrote these. */
  Arrived: { ids: Schema.Array(Schema.String) },
  BroughtUp: { id: Schema.String, there: Schema.Boolean },
  /** Something opened over the grid, or closed and showed it again. */
  ChangedCover: {
    /** What was open before, if anything. The cursor may come back from it. */
    left: Schema.NullOr(Schema.String),
  },
  /** Something else is in focus, so nothing on screen has to stay. */
  ChangedFocus: {},
  ClickedShowNew: {},
  Copied: { id: Schema.String },
  FailedCopy: { id: Schema.String },
  Focused: { byTouch: Schema.Boolean, id: Schema.String },
  LeftFocus: {},
  Measured: { size: Size },
  /** What came is not new any more. */
  Met: {},
  PressedCopy: {},
  PressedMove: { key: Schema.Literals(MOVE_KEYS) },
  Scrolled: { scrolled: Schema.Boolean, top: Schema.Number },
  /** A **Note** goes to the archive or **Trash**. */
  Leaves: { id: Schema.String },
  /** The menu of a card opens, or closes. */
  AskedMenu: { menu: MenuFor },
  ClickedArchive: { id: Schema.String },
  ClosedMenu: {},
  MovedPin: { id: Schema.String, place: PinPlace },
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

const Meet = Command.make("MeetCards", { mode: "switch" }, () =>
  Effect.as(Effect.sleep(FRESH_FOR), NoteGridMessage.Met())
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

/** The new **Note** flies from where it was written to its card. */
const LandOnCard = Command.make(
  "LandOnCard",
  { args: { id: Schema.String }, mode: "switch" },
  ({ id }) =>
    whenDrawn(cardAt(id), (card) => {
      if (usedPointer()) {
        flyPlane(
          { x: innerWidth / 2, y: innerHeight * 0.45 },
          middleOf(card.getBoundingClientRect()),
          "kept"
        );
      }
    })
);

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
const drawnFrom = <Placed extends Pick<Card, "index" | "lines" | "top">>(
  cards: readonly Placed[],
  seen: Seen,
  reach = -1
) => {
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
): readonly string[] => held ?? orderToHold(book, focus);

/** The line of words above the pinned ones, and above the others. */
const HEADING = 1.5;

/** Where the pinned ones are, and at what line the others start below them. */
const placesOf = ({ notes, pinned }: ShownNotes, room: Room) => {
  const placed = pinnedRows(pinned, room);
  const others = notes.length > 0 ? HEADING : 0;
  return {
    below: pinned.length > 0 ? HEADING + placed.lines + others : 0,
    placed,
  };
};

/** The cards around one, by its place among all, in the lines of the grid. */
const cardsAround = (
  at: number,
  cards: readonly Card[],
  { below, placed }: ReturnType<typeof placesOf>,
  pinned: number
): readonly Card[] => [
  ...(at > pinned + NEARBY ? [] : placed.rows).flatMap((row) =>
    row.cards.map((card) => ({ ...card, top: card.top + HEADING }))
  ),
  ...cards
    .slice(Math.max(0, at - pinned - NEARBY), Math.max(0, at - pinned + NEARBY))
    .map((card) => ({
      ...card,
      index: card.index + pinned,
      top: card.top + below,
    })),
];

/** Whether the card of this **Note** is in the document, or about to be. */
const isDrawn = (
  id: string,
  cards: readonly Card[],
  { below, placed }: ReturnType<typeof placesOf>,
  seen: Seen
) =>
  placed.rows.some((row) => row.cards.some((card) => card.id === id)) ||
  drawnFrom(cards, { ...seen, top: seen.top - below }).some(
    (card) => card.id === id
  );

const isShown = (book: NoteBook | undefined, focus: FocusOn, id: string) => {
  const note = book?.notes.get(id);
  return note !== undefined && isInFocus(focus, note);
};

/** What just opened, if it is a **Note** that nobody wrote yet. */
const freshIn = (book: NoteBook | undefined, over: string | null) =>
  over !== null && (book?.notes.get(over)?.draft ?? true) ? over : null;

/** The cursor leaves a card that goes away for the one beside it. */
const moveOn = (
  book: NoteBook | undefined,
  /** The order to hold, and the one on screen, which has the pins first. */
  { held, order }: Record<"held" | "order", readonly string[]>,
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
        model: { current: next, focused: true, held, moving: true },
      };
};

/** `moveOn`, from a card that is still on the screen. */
const passOn = (
  book: NoteBook | undefined,
  held: readonly string[] | null,
  id: string,
  focus: FocusOn
) =>
  moveOn(
    book,
    {
      held: orderOf(book, held, focus),
      order: onScreen(shownNotes(book, held, focus)).map((note) => note.id),
    },
    id,
    focus
  );

/** How many **Notes** there are, or why nobody knows. */
const standing = (book: NoteBook | undefined, count: number) => {
  switch (book?.connection) {
    case "live":
      return count > 0 && text.noteCount(count);
    case "lost":
      return book.limited ? text.limitedBriefly : text.reconnecting;
    case "signedOut":
      return false;
    default:
      return book?.copied
        ? count > 0 && text.noteCount(count)
        : text.connecting;
  }
};

/** On a phone it only takes a line where it says that something is missing. */
const standingLook = (book: NoteBook | undefined) =>
  [
    "text-[0.8125rem] text-soft max-md:w-full max-md:px-4 max-md:pb-2 max-md:empty:hidden",
    (book?.connection === "live" ||
      (book?.copied && book.connection === "connecting")) &&
      "max-md:sr-only",
  ]
    .filter(Boolean)
    .join(" ");

/** What a card says of the place of its **Note**. */
const aboutPlace = (book: NoteBook, note: LocalNote, atWork: boolean) => {
  const place = destinationOf(book.collections, note.collection);
  return [
    atWork,
    isPending(book, note),
    note.collection === null ? undefined : place.name,
    place.icon,
    place.color,
    place.paper,
    atWork ? undefined : visibilityWords[visibilityOf(book, note, null)],
  ] as const;
};

/** What a key does on a card. */
const pressed = (event: Html.KeyPayload) => {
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
};

/** Says where a **Note** is that the grid does not show now. */
const keptWords = (book: NoteBook | undefined, { collection }: LocalNote) =>
  text.keptIn(
    collection === null
      ? null
      : destinationOf(book?.collections ?? [], collection).name
  );

const cardEvents: CardEvents<typeof NoteGridMessage.Type> = {
  asked: (menu) => NoteGridMessage.AskedMenu({ menu }),
  focused: (id) =>
    NoteGridMessage.Focused({ byTouch: touch.matches && usedPointer(), id }),
  archived: (id) => NoteGridMessage.ClickedArchive({ id }),
};

const headingLook = "flex items-center text-[0.8125rem] text-soft";

/**
 * Every **Note** as a card: the pinned ones in the order set by hand, and then
 * the others, newest first. Once someone scrolls, points the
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
    /** The ones that just came from another browser. */
    arrived: Schema.Array(Schema.String),
    focused: Schema.Boolean,
    /** The order on screen while it may not change. */
    held: Schema.NullOr(Schema.Array(Schema.String)),
    layout: Schema.instanceOf(Layout),
    menu: MenuFor,
    moves: Schema.instanceOf(Moves),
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
    /** In a **Restricted Session**. See `NoteReader`. */
    atWork: Schema.Boolean,
    searching: Schema.Boolean,
  }),
  queries: {
    arrivals: {
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result)
          ? NoteGridMessage.Arrived({ ids: result.value })
          : undefined,
      query: Arrivals,
    },
    book: { args: () => ({}), query: LiveNotes },
  },
  reads: {
    focus: {
      onChange: () => NoteGridMessage.ChangedFocus(),
      provider: Focus,
    },
  },
})
  .make({
    init: () => ({
      arrived: [],
      current: null,
      focused: false,
      fresh: null,
      held: null,
      layout: new Layout(),
      menu: null,
      moves: new Moves(),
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
      AskedMenu: ($, { menu }) => $.evolve({ menu }),
      ClosedMenu: ($) =>
        $.evolve({ menu: (menu) => menu && { ...menu, open: false } }),
      MovedPin: ($, { id, place }) =>
        $.run(
          Pin.make({ id, place }),
          FocusGrip.make({ id }).pipe(Command.asNoop)
        ),
      Arrived: ($, { ids }) =>
        $.evolve({ arrived: (before) => [...before, ...ids] }).run(Meet.make()),
      Met: ($) => $.evolve({ arrived: [] }),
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
              FocusCard.make({ id: back, whole: there }).pipe(Command.asNoop),
              ...(there && id === $.model.fresh
                ? [LandOnCard.make({ id }).pipe(Command.asNoop)]
                : [])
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
        const shown = shownNotes(book, held, focus);
        // Thrown away while it was open, or moved out of what is in focus.
        const leaves = left !== null && !isShown(book, focus, left);
        if (leaves && order.includes(left)) {
          const { commands, model } = moveOn(
            book,
            { held: order, order },
            left,
            focus
          );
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
        const { size } = $.model;
        const places = size && placesOf(shown, size.room);
        const drawn =
          places &&
          left !== null &&
          isDrawn(left, layout.cards, places, $.model);
        const back = drawn
          ? left
          : (onScreen(shown).find(({ id }) => id === current)?.id ?? null);
        if (left !== null && back !== null) {
          return $.evolve({ current: back, focused: true }).run(
            FocusCard.make({ id: back, whole: false }).pipe(Command.asNoop)
          );
        }
        return here || scrolled || shown.arrived > 0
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
      Copied: ($, { id }) =>
        $.send(CopyNotice, copyNotice.Copied({ id, quick: true })).send(
          Toast,
          toast.Said({ mood: "wink", words: text.copied })
        ),
      FailedCopy: ($, { id }) =>
        $.send(CopyNotice, copyNotice.FailedCopy({ id }))
          .send(Toast, toast.Withdrawn())
          .run(
            Navigation.ReadNote.push({ params: { id } }).pipe(Command.asNoop)
          ),
      Focused: ($, { byTouch, id }) =>
        byTouch
          ? // A finger does not stay on a card, so nothing waits for it.
            $.evolve({
              current: id,
              focused: false,
              held: (held) => ($.model.scrolled ? held : null),
              moving: false,
            })
          : $.evolve({
              current: id,
              focused: true,
              held: (held) =>
                orderOf(bookOf($.queries.book), held, $.reads.focus),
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
        const shown = shownNotes(bookOf($.queries.book), held, $.reads.focus);
        const { notes } = shown;
        const top =
          $.model.top - (before ? placesOf(shown, before.room).below : 0);
        const first = layout.cards.find((card) => card.top >= top);
        if (
          !(before && scrolled && first) ||
          top < 0 ||
          before.room === size.room
        ) {
          return next;
        }
        // Another width puts every card on another line.
        const { cards } = layout.arrange(notes, size.room, {
          reach: first.index,
          still: held !== null,
          until: 0,
        });
        return $.evolve({
          size,
          top: stepOf(
            (cards[first.index]?.top ?? 0) + placesOf(shown, size.room).below
          ),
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
                    ? NoteGridMessage.Copied({ id })
                    : NoteGridMessage.FailedCopy({ id })
                )
              )
            );
      },
      PressedMove: ($, { key }) => {
        const { current, held, layout, size } = $.model;
        const shown = shownNotes(bookOf($.queries.book), held, $.reads.focus);
        const notes = onScreen(shown);
        const from = notes.findIndex(({ id }) => id === current);
        const cards = size
          ? cardsAround(
              from,
              layout.cards,
              placesOf(shown, size.room),
              shown.pinned.length
            )
          : [];
        const to = notes[neighbour(cards, from, key, notes.length)]?.id;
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
      ClickedArchive: ($, { id }) => {
        const book = bookOf($.queries.book);
        const { commands, model } = passOn(
          book,
          $.model.held,
          id,
          $.reads.focus
        );
        return $.evolve(model)
          .send(Toast, putAwayToast(book, id, "archived"))
          .run(...commands, PutAway.make({ id, where: "archived" }));
      },
      Leaves: ($, { id }) => {
        const { commands, model } = passOn(
          bookOf($.queries.book),
          $.model.held,
          id,
          $.reads.focus
        );
        return $.evolve(model).run(...commands);
      },
    },
    view: (h, model) => {
      const { arrived: news, current, held, layout, menu, moves, size } = model;
      const { atWork, over } = h.props;
      const { focus } = h.reads;
      const book = bookOf(h.queries.book);
      const shown = shownNotes(book, held, focus);
      const { arrived, notes, pinned } = shown;
      const total = notes.length + pinned.length;
      const connection = book?.connection ?? "connecting";
      const missing = book && missingFrom(book);
      const reach = current ? notes.findIndex(({ id }) => id === current) : -1;
      const places = size && placesOf(shown, size.room);
      /** The same view, in the lines of the ones that are not pinned. */
      const lower = { ...model, top: model.top - (places?.below ?? 0) };
      const all =
        size &&
        layout.arrange(notes, size.room, {
          reach,
          still: held !== null,
          until: lastLine(lower),
        });
      const cards = all
        ? drawnFrom(all.cards, lower, reach).flatMap((card) => {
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
              "flex flex-none flex-wrap items-center gap-x-3 md:min-h-12 md:px-6"
            )
            .children(
              h.h1
                .class("font-semibold text-fg text-lg max-md:sr-only")
                .children(text.notes),
              h.span
                .class(standingLook(book))
                .children(standing(book, total + arrived)),
              FilterBar(h, {})
            ),
          h.div
            .attr("data-grid", "")
            .class(
              "relative min-h-0 flex-1 overflow-y-auto px-6 pb-6 max-md:pb-24 [overflow-anchor:none] [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] max-md:px-4"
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
              h.div
                .ref(Top)
                .class("-mb-4 h-4")
                .onMount(
                  MovesItems({
                    moves,
                    turn: moves.show({ book, focus, room: size?.room, shown }),
                  })
                ),
              missing !== undefined &&
                h.div
                  .class(
                    "mb-4 flex max-w-160 flex-wrap items-center gap-3 rounded-xl bg-panel p-4"
                  )
                  .children(
                    h.p
                      .attr("role", "status")
                      .class("min-w-[min(12.5rem,100%)] flex-1")
                      .children(missing),
                    connection !== "signedOut" && RetryButton(h, {})
                  ),
              book?.complete &&
                total === 0 &&
                (focus === null
                  ? EmptyGrid(
                      h,
                      atWork ? book.collections.map(({ name }) => name) : null,
                      h.id("flight")
                    )
                  : nothingInFocus(h, book, focus)),
              book &&
                size &&
                places &&
                pinned.length > 0 && [
                  h.h2
                    .key("pinned")
                    .class(headingLook)
                    .style({ height: `${HEADING * LINE}rem` })
                    .children(text.pinned),
                  pinnedCards(
                    h,
                    {
                      above: HEADING,
                      atWork,
                      // The cursor may be on its way to one far above.
                      isDrawn: (row) =>
                        row.cards.some(({ id }) => id === current) ||
                        drawnFrom(
                          [{ ...row, index: -2, top: row.top + HEADING }],
                          model
                        ).length > 0,
                      moved: (pin) => NoteGridMessage.MovedPin(pin),
                      notes: pinned,
                      placed: places.placed,
                      pressed,
                    },
                    (note, card, grip, look) =>
                      noteCard(
                        h,
                        note,
                        card,
                        size.room.column,
                        pinned.length,
                        false,
                        ...aboutPlace(book, note, atWork),
                        isMenuOpen(menu, note.id),
                        cardEvents,
                        grip,
                        look
                      )
                  ),
                  notes.length > 0 &&
                    h.h2
                      .key("others")
                      .class(headingLook)
                      .style({
                        height: `${HEADING * LINE + GAP}rem`,
                        paddingTop: `${GAP}rem`,
                      })
                      .children(text.otherNotes),
                ],
              book &&
                all &&
                places &&
                notes.length > 0 &&
                h.ul
                  .attr(
                    "aria-label",
                    pinned.length > 0 ? text.otherNotes : undefined
                  )
                  .attr("data-above", `${places.below * LINE}`)
                  .class("relative")
                  .style({ height: `${all.lines * LINE - GAP}rem` })
                  .on("keydown", pressed, { preventDefault: true })
                  .onMount(
                    ArrangeRest({ complete: all.complete, layout }).pipe(
                      Mount.map(() => NoteGridMessage.ArrangedRest())
                    )
                  )
                  .children(
                    cards.map(({ card, note }) =>
                      h.lazy(
                        noteCard<typeof NoteGridMessage.Type>,
                        note,
                        card,
                        size.room.column,
                        notes.length,
                        news.includes(note.id),
                        ...aboutPlace(book, note, atWork),
                        isMenuOpen(menu, note.id),
                        cardEvents
                      )
                    )
                  )
            ),
          menu &&
            NoteMenu(h, {
              onEmit: {
                Closed: () => NoteGridMessage.ClosedMenu(),
                Leaves: ({ id }) => NoteGridMessage.Leaves({ id }),
              },
              props: { atWork, menu, reading: false },
            }),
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
                    "min-h-10 rounded-full border border-toast-line bg-toast px-4 font-semibold text-fg text-sm transition-[opacity,scale] duration-swap ease-out starting:opacity-0"
                  )
                  .on("click", NoteGridMessage.ClickedShowNew())
                  .children(text.newNotes(arrived))
            )
        );
    },
  })
  .pipe(
    Component.provide([
      Arrivals.layer,
      BringUp.layer,
      CopyBody.layer,
      LiveNotes.layer,
      Pin.layer,
      PutAway.layer,
    ])
  );
