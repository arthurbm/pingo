import { Schema } from "effect";
import type { View } from "effect/ui";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { BringBackButton } from "#archive/bring-back-button";
import { Icon } from "#icons";
import { LabelsButton } from "#labels/labels-button";
import { PinButton } from "#pins/pin-button";
import { AppRoute } from "#routes";
import { dayOf, erasureOf, text, timeOf } from "#text";
import { RestoreButton } from "#trash/restore-button";
import { wayOut as closes, wayBack } from "#way-out";
import { Preserved } from "#work/preserved";
import { absence } from "./absence.ts";
import { BothVersions } from "./both-versions.ts";
import { CopyButton } from "./copy-button.ts";
import { CopyNotice } from "./copy-notice.ts";
import type { Destination } from "./destination.ts";
import { destinationOf } from "./destination.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { continueAtEnd, StartAtEnd } from "./long-text.ts";
import { isMenuOpen, MenuFor, moreButton, NoteMenu } from "./note-menu.ts";
import type { LocalNote } from "./note-record.ts";
import type { NoteBook } from "./note-sync.ts";
import { OpenNote } from "./open-note.ts";
import { PutAwayButton } from "./put-away-button.ts";
import { ReadingText } from "./reading-text.ts";
import { RefusedNote } from "./refused-note.ts";
import { WhoSees } from "./who-sees.ts";

const NoteReaderMessage = UiSchema.TaggedEnum({
  AskedMenu: { menu: MenuFor },
  ClosedMenu: {},
  ClickedEdit: {},
  /** The person goes on writing after the last word. */
  ContinuedAtEnd: {},
  ThrewAway: {},
});
const NoteReaderEvents = UiSchema.TaggedEnum({
  /** The **Note** goes to the archive or **Trash**, so nobody reads it here. */
  ThrewAway: {},
});

/**
 * What a person can do to an open **Note**, besides copying it. A computer has
 * room for all of it. A phone keeps the way to edit, and the rest in the menu.
 */
const changes = (
  h: Html.H<typeof NoteReaderMessage.Type>,
  { archived, id, state }: LocalNote,
  {
    atWork,
    menuOpen,
    pinned,
  }: Record<"atWork" | "menuOpen" | "pinned", boolean>
) => [
  h.div
    .class("flex-none md:hidden")
    .children(
      moreButton(h, id, menuOpen, "main", (menu) =>
        NoteReaderMessage.AskedMenu({ menu })
      )
    ),
  h.div.class("flex flex-none items-center max-md:hidden").children(
    LabelsButton(h, { props: { id, look: "icon" } }),
    !(atWork || archived) && PinButton(h, { props: { id, pinned } }),
    archived && BringBackButton(h, { props: { id, look: "main" } }),
    // Text that could not be saved has no place in either.
    state._tag !== "Refused" &&
      (["archived", "trashed"] as const)
        .filter((where) => !(archived && where === "archived"))
        .map((where) =>
          PutAwayButton(h, {
            key: where,
            onEmit: { Leaves: () => NoteReaderMessage.ThrewAway() },
            props: { id, where },
          })
        )
  ),
  h.a
    .attrs({
      href: AppRoute.EditNote.href({ params: { id } }),
      title: text.edit,
    })
    .class(
      "press flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-xl font-semibold text-soft hover:bg-tint hover:text-fg max-md:min-h-12.5 max-md:bg-control max-md:px-5 max-md:text-text"
    )
    // Any other click opens it in another tab, as a link does.
    .on(
      "click",
      ({ alt, button, ctrl, meta, shift }) =>
        button === 0 && !(alt || ctrl || meta || shift)
          ? NoteReaderMessage.ClickedEdit()
          : undefined,
      { preventDefault: true }
    )
    .children(
      Icon(h, "pen"),
      h.span.class("@max-[18rem]:sr-only md:sr-only").children(text.edit)
    ),
];

/** Where closing leads: to the screen that the **Note** was opened from. */
const wayOut = (thrown: boolean, fromArchive: boolean) => {
  if (thrown) {
    return { href: AppRoute.Trash.href(), label: text.backToTrash };
  }
  return wayBack(fromArchive);
};

const placeOf = (book: NoteBook | undefined, note: LocalNote | undefined) =>
  destinationOf(book?.collections ?? [], note?.collection ?? null);

/** The name of its **Collection**, in its color. Nothing for the **Inbox**. */
const nameIn = <M>(h: Html.H<M>, { color, id, name }: Destination) =>
  id !== null && h.span.class(color, "font-medium").children(name, ", ");

/** What a phone has above the text: the way back, and about the **Note**. */
const phoneBar = <M>(
  h: Html.H<M>,
  exit: ReturnType<typeof wayOut>,
  about: readonly View.Input<M>[]
) =>
  h.header
    .class("flex h-15 flex-none items-center gap-1 px-2.5 md:hidden")
    .children(
      h.a
        .attrs({ ...closes, "aria-label": exit.label, href: exit.href })
        .class(
          "press grid size-tap flex-none place-items-center rounded-xl text-text"
        )
        .children(Icon(h, "back")),
      h.span.class("min-w-0 truncate text-sm text-soft").children(...about)
    );

/** The **Labels** of a **Note**, under its text. */
const labelsUnder = <M>(h: Html.H<M>, note: LocalNote) =>
  note.labels.length > 0 &&
  h.ul
    .attr("aria-label", text.labels)
    .class("mt-5 flex max-w-160 flex-wrap gap-1.5")
    .children(
      note.labels.map((name) =>
        h.li
          .key(name)
          .class(
            "wrap-anywhere rounded-full bg-control px-3 py-0.5 text-sm text-text leading-5.5"
          )
          .children(name)
      )
    );

/** One **Note** to read and copy, even from **Trash**. */
export const NoteReader = Html.component({
  events: NoteReaderEvents,
  message: NoteReaderMessage,
  model: Schema.Struct({ menu: MenuFor }),
  name: "NoteReader",
  props: Schema.Struct({
    /** Whether it was opened from the archive, which is then the way back. */
    fromArchive: Schema.Boolean,
    /** In a **Restricted Session**, where who sees it goes without saying. */
    atWork: Schema.Boolean,
    id: Schema.String,
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
  reads: { notice: CopyNotice },
})
  .make({
    init: () => ({ menu: null }),
    update: {
      AskedMenu: (_, { menu }) => ({ menu }),
      ClosedMenu: ($) =>
        $.evolve({ menu: (menu) => menu && { ...menu, open: false } }),
      ClickedEdit: ($) =>
        $.run(
          OpenNote.make({ id: $.props.id, to: "edit" }).pipe(Command.asNoop)
        ),
      ContinuedAtEnd: ($) =>
        $.run(
          StartAtEnd.make({ id: $.props.id }),
          OpenNote.make({ id: $.props.id, to: "edit" }).pipe(Command.asNoop)
        ),
      ThrewAway: ($) => $.emit(NoteReaderEvents.ThrewAway()),
    },
    view: (h, { menu }) => {
      const { atWork, fromArchive, id } = h.props;
      const book = bookOf(h.queries.book);
      const thrown = book?.trash.get(id);
      const note = book?.notes.get(id) ?? thrown;
      const { failed } = h.reads.notice;
      const byHand = failed?.id === id ? failed.attempt : 0;
      const moment =
        (thrown && erasureOf(thrown.eraseAt)) ||
        (note && `${dayOf(note.editedAt)}, ${timeOf(note.editedAt)}`);
      const place = placeOf(book, note);
      const exit = wayOut(thrown !== undefined, fromArchive);
      const back = phoneBar(h, exit, [
        note?.archived && `${text.archived}. `,
        nameIn(h, place),
        moment,
      ]);
      const closing = h.a
        .attrs({
          ...closes,
          "aria-label": exit.label,
          href: exit.href,
          title: exit.label,
        })
        .class(
          "ml-1 grid size-10 flex-none place-items-center rounded-xl text-soft hover:bg-tint hover:text-fg max-md:hidden"
        )
        .children(Icon(h, "close"));
      if (!note) {
        return h.article
          .class("flex min-h-0 flex-1 flex-col")
          .children(
            back,
            h.div.class("flex justify-end p-3 max-md:hidden").children(closing),
            h.p
              .class("px-5.5 py-4 text-soft md:px-14 md:pt-0 md:pb-10")
              .children(absence(book, text.signedOut) ?? text.noteNotFound)
          );
      }
      return h.article.class("flex min-h-0 flex-1 flex-col").children(
        back,
        h.div
          .class(
            "@container flex flex-none items-center gap-2 max-md:order-last max-md:flex-wrap max-md:border-line max-md:border-t max-md:bg-tools max-md:px-3.5 max-md:pt-2.25 max-md:pb-[calc(0.625rem+env(safe-area-inset-bottom))] md:mt-2 md:h-13 md:pr-4 md:pl-14"
          )
          .children(
            h.div
              .class(
                "mr-auto min-w-0 text-[0.8125rem] text-soft leading-4.5 max-md:hidden"
              )
              .children(
                thrown &&
                  h.p.class("font-semibold text-fg").children(text.inTrash),
                note.archived &&
                  h.p.class("font-semibold text-fg").children(text.archived),
                h.p.children(moment),
                place.id !== null &&
                  h.p
                    .class("flex flex-wrap gap-x-2")
                    .children(
                      place.name,
                      !atWork &&
                        h.b
                          .class("font-semibold text-notice")
                          .children(WhoSees(h, { props: { id } }))
                    )
              ),
            thrown
              ? [
                  CopyButton(h, { key: "copy", props: { id, look: "plain" } }),
                  RestoreButton(h, { props: { id, look: "main" } }),
                ]
              : [
                  ...changes(h, note, {
                    atWork,
                    menuOpen: isMenuOpen(menu, id),
                    pinned: book?.pins.includes(id) === true,
                  }),
                  CopyButton(h, { key: "copy", props: { id, look: "main" } }),
                ],
            closing
          ),
        byHand > 0 &&
          h.p
            .attr("role", "alert")
            .class("flex-none px-5.5 pt-3 text-notice md:px-14")
            .children(text.copyFailed),
        h.div
          .class("@container relative flex min-h-0 flex-1 flex-col")
          .children(
            h.div
              .attrs({ "data-scroller": id, tabindex: "0" })
              .class(
                // Over the grid the border of the panel shows the focus: a frame around
                // the text would weigh more than the text.
                "-outline-offset-2 min-h-0 flex-1 overflow-y-auto px-5.5 pt-1.5 pb-18 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:pt-3.5 md:pr-10 md:pb-15 md:pl-14 md:outline-none"
              )
              .children(
                note.title.trim() === ""
                  ? h.h1.class("sr-only").children(text.reading)
                  : h.h1
                      .class(
                        "wrap-anywhere mb-3 max-w-160 font-bold text-2xl text-fg leading-tight md:text-[1.625rem]"
                      )
                      .children(note.title),
                h.div
                  .key(id)
                  .class(
                    "wrap-anywhere max-w-160 select-text whitespace-pre-wrap text-lg leading-7 md:text-[1.0625rem] md:leading-6.75"
                  )
                  .onMount(
                    ReadingText({ body: note.body, selections: byHand })
                  ),
                labelsUnder(h, note)
              ),
            !thrown && continueAtEnd(h, NoteReaderMessage.ContinuedAtEnd())
          ),
        menu &&
          NoteMenu(h, {
            onEmit: {
              Closed: () => NoteReaderMessage.ClosedMenu(),
              Leaves: () => NoteReaderMessage.ThrewAway(),
            },
            props: { atWork, menu, reading: true },
          }),
        atWork
          ? Preserved(h, { props: { id } })
          : BothVersions(h, { props: { id } }),
        note.state._tag === "Refused" &&
          RefusedNote(h, { props: { atWork, id, reason: note.state.reason } })
      );
    },
  })
  .pipe(Component.provide([LiveNotes.layer, StartAtEnd.layer]));
