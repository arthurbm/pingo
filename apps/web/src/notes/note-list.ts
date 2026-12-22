import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { Icon } from "#icons";
import { Plane } from "#pingo";
import { AppRoute } from "#routes";
import { SearchButton } from "#search/search-button";
import { Settles } from "#settle";
import { dayOf, text, timeOf } from "#text";
import { Arrivals } from "./arrivals.ts";
import { CopyButton } from "./copy-button.ts";
import { RetryButton } from "./device-notice.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { newestFirst } from "./newest-first.ts";
import type { LocalNote } from "./note-record.ts";
import type { NoteBook } from "./note-sync.ts";
import { isPending } from "./note-sync.ts";

const NoteListMessage = UiSchema.TaggedEnum({
  /** Another browser wrote these. */
  Arrived: { ids: Schema.Array(Schema.String) },
  ClickedShowNew: {},
  /** They are not new anymore. */
  Met: {},
  ReachedTop: {},
  ScrolledAway: { order: Schema.Array(Schema.String) },
});

/** Long enough to look for the word after the movement caught the eye. */
const Meet = Command.make("MeetNotes", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("6 seconds"), NoteListMessage.Met())
);

const Top = Html.ref("NoteListTop", "div");
const WHITESPACE = /\s+/gu;

/** The start of a text on one line. Never used for copying. */
const preview = (body: string) =>
  body.slice(0, 400).replace(WHITESPACE, " ").trim();

const noteRow = <M>(
  h: Html.H<M>,
  note: LocalNote,
  open: boolean,
  pending: boolean,
  fresh: boolean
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
      "group relative flex items-center rounded-lg max-md:rounded-none max-md:pr-2 max-md:not-first:before:absolute max-md:not-first:before:inset-x-5.5 max-md:not-first:before:top-0 max-md:not-first:before:h-px max-md:not-first:before:bg-line/65",
      open ? "md:bg-tint" : "md:hover:bg-panel"
    )
    .children(
      h.a
        .attrs({
          "aria-current": open ? "page" : undefined,
          href: AppRoute.ReadNote.href({ params: { id: note.id } }),
        })
        .class(
          "-outline-offset-2 grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-lg px-2.5 py-2.25 max-md:py-3 max-md:pr-1 max-md:pl-5.5"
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
              fresh &&
                h.b
                  .class(
                    "mr-2 inline-flex items-center gap-1.25 align-bottom font-semibold text-accent"
                  )
                  .children(
                    h.span
                      .class("lands h-3.25 w-5 flex-none")
                      .children(Plane(h)),
                    text.fresh
                  ),
              pending &&
                h.b
                  .class(
                    "mr-2 inline-flex items-center gap-1 align-bottom font-semibold text-notice [&_svg]:size-3.5"
                  )
                  .children(Icon(h, "clock"), text.pending),
              timeOf(note.editedAt)
            )
        ),
      h.div
        .class(
          // Beside the first line only, which leaves it room. The time is below.
          "md:absolute md:top-1.25 md:right-1 md:opacity-0 md:focus-within:opacity-100 md:group-hover:opacity-100"
        )
        .children(
          CopyButton(h, { key: note.id, props: { id: note.id, look: "icon" } })
        )
    );
};

const where = {
  failed: text.onlyHere,
  kept: text.keptHere,
  unused: text.onlyHere,
};

/** What is missing here while the server is out of reach, or `undefined`. */
const absence = (book: NoteBook): string | undefined => {
  const waiting = Array.from(book.notes.values()).some((note) =>
    isPending(book, note)
  );
  const signedOut = book.connection === "signedOut";
  if (
    !(signedOut || book.connection === "lost") ||
    (book.complete && !waiting)
  ) {
    return;
  }
  return [
    // `SignInNotice` already asks for the login.
    !signedOut && text.offline,
    waiting && where[book.device],
    !book.complete && (signedOut ? text.signedOutList : text.offlineList),
  ]
    .filter(Boolean)
    .join(" ");
};

/**
 * Every **Note**, newest first. Once scrolled, it holds its order so nothing
 * moves under the reader, and counts what arrived instead.
 */
export const NoteList = Html.component({
  message: NoteListMessage,
  model: Schema.Struct({
    /** The **Notes** that just came from another browser. */
    fresh: Schema.Array(Schema.String),
    /** The order on screen while scrolled. `null` follows the notes. */
    held: Schema.NullOr(Schema.Array(Schema.String)),
  }),
  name: "NoteList",
  props: Schema.Struct({
    open: Schema.NullOr(Schema.String),
    /** In a **Restricted Session**, which has no editor to go back to. */
    readOnly: Schema.Boolean,
  }),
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
})
  .make({
    init: () => ({ fresh: [], held: null }),
    update: {
      Arrived: ($, { ids }) =>
        $.evolve({ fresh: (fresh) => [...fresh, ...ids] }).run(Meet.make()),
      ClickedShowNew: ($) =>
        $.evolve({ held: null }).run(
          HtmlCommand.ScrollIntoView.make({ ref: Top }).pipe(Command.asNoop)
        ),
      Met: ($) => $.evolve({ fresh: [] }),
      ReachedTop: ($) => $.evolve({ held: null }),
      ScrolledAway: ($, { order }) => $.evolve({ held: order }),
    },
    view: (h, { fresh, held }) => {
      const book = bookOf(h.queries.book);
      const latest = newestFirst(book?.notes.values() ?? []);
      const kept = new Set(held);
      const shown = held
        ? held.flatMap((id) => book?.notes.get(id) ?? [])
        : latest;
      const arrived = held
        ? latest.filter(({ id }) => !kept.has(id)).length
        : 0;
      const connection = book?.connection ?? "connecting";
      const missing = book && absence(book);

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
              "flex h-15 flex-none items-center gap-3 pr-2.5 pl-5.5 md:h-13 md:px-5"
            )
            .children(
              h.h2
                .class("font-bold text-fg text-xl md:font-semibold md:text-lg")
                .children(text.notes),
              h.span
                .class("ml-auto text-[0.8125rem] text-soft")
                .children(
                  connection === "lost" && text.reconnecting,
                  connection === "connecting" && text.connecting,
                  connection === "live" &&
                    latest.length > 0 &&
                    text.noteCount(latest.length)
                ),
              !h.props.readOnly &&
                h.div
                  .class("flex-none md:hidden")
                  .children(SearchButton(h, {})),
              !h.props.readOnly &&
                h.a
                  .attrs({
                    "aria-label": text.close,
                    href: AppRoute.Capture.href(),
                  })
                  .class(
                    "press grid size-11.5 place-items-center rounded-xl text-text md:hidden"
                  )
                  .children(Icon(h, "close"))
            ),
          h.div
            .class(
              "min-h-0 flex-1 overflow-y-auto pb-6 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:px-2.5"
            )
            .on("scroll", ({ top }) => {
              if (top > 0 && held === null) {
                return NoteListMessage.ScrolledAway({
                  order: latest.map(({ id }) => id),
                });
              }
              if (top <= 0 && held !== null) {
                return NoteListMessage.ReachedTop();
              }
            })
            .onMount(Settles())
            .children(
              h.div.ref(Top),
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
                shown.length === 0 &&
                h.div
                  .class("px-5.5 py-6 md:px-2.5")
                  .children(
                    h.p.class("font-semibold text-fg").children(text.noNotes),
                    !h.props.readOnly &&
                      h.p.class("text-soft").children(text.emptyListHint)
                  ),
              days.map(({ day, notes }) =>
                h.section
                  .key(day)
                  .children(
                    h.h3
                      .class(
                        "px-5.5 pt-3 pb-1 text-sm text-soft md:px-2.5 md:text-[0.8125rem]"
                      )
                      .children(day),
                    h.ul(
                      notes.map((note) =>
                        h.lazy(
                          noteRow,
                          note,
                          note.id === h.props.open,
                          book !== undefined && isPending(book, note),
                          fresh.includes(note.id)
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
              .children(text.newNotes(arrived))
        );
    },
  })
  .pipe(Component.provide([Arrivals.layer, LiveNotes.layer]));
