import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { Icon } from "#icons";
import { LabelsButton } from "#labels/labels-button";
import { PingoFlight } from "#mascot/scene";
import { PingoMenu } from "#pingo-menu";
import { AppRoute } from "#routes";
import { text, waitOf } from "#text";
import { Preserved } from "#work/preserved";
import { WorkDock } from "#work/work-dock";
import { BothVersions } from "./both-versions.ts";
import { DeviceNotice, OfflineNotice } from "./device-notice.ts";
import type { NewNoteBy } from "./keeping.ts";
import { Keeping } from "./keeping.ts";
import { goToEnd } from "./long-text.ts";
import { NoteDock, noteDockEvents } from "./note-dock.ts";
import { NoteField } from "./note-field.ts";
import { NoteInTrash } from "./note-in-trash.ts";
import { NoteTrouble } from "./note-trouble.ts";
import { RefusedNote, refusalOf } from "./refused-note.ts";
import type { SaveStatus } from "./save-status.ts";
import { NoteSaveStatus } from "./save-status.ts";
import { WaitingNotes } from "./waiting-notes.ts";

const words: Record<Exclude<SaveStatus, number>, string | undefined> = {
  blank: undefined,
  Full: text.notSaved,
  NotFound: text.notSaved,
  offline: text.pendingOffline,
  Paused: text.notSaved,
  retrying: text.retrying,
  Stale: text.notSaved,
  saved: text.saved,
  saving: text.saving,
  signedOut: text.pendingSignIn,
  TooLong: text.notSaved,
  undecided: text.undecided,
  trashed: text.inTrash,
};

const wordsOf = (status: SaveStatus) =>
  typeof status === "number"
    ? text.pendingLimited(waitOf(status))
    : words[status];

/** What an empty editor says of the other notes. Its own words win over it. */
const newsOf = (others: number, slow: boolean) => {
  if (others > 0) {
    return text.pendingNotes(others);
  }
  return slow ? text.saving : undefined;
};

const Purpose = Schema.Literals(["capture", "edit", "grid"]);

/** Where the editor goes back to, unless it is where everything starts. */
const wayBack = (purpose: typeof Purpose.Type, id: string) =>
  ({
    capture: undefined,
    edit: {
      href: AppRoute.ReadNote.href({ params: { id } }),
      label: text.backToReading,
    },
    grid: { href: AppRoute.Notes.href(), label: text.backToNotes },
  })[purpose];

const NoteEditorMessage = UiSchema.TaggedEnum(noteDockEvents);
/** The person asked for another **Note** while this one is open. */
const NoteEditorEvents = UiSchema.TaggedEnum(noteDockEvents);

type EditorMessage = typeof NoteEditorMessage.Type;
const askedNewNote = ({ by }: { readonly by: typeof NewNoteBy.Type }) =>
  NoteEditorMessage.AskedNewNote({ by });

/** Under the text: where the **Note** is or goes. */
const under = (
  h: Html.H<EditorMessage>,
  id: string,
  status: SaveStatus,
  work: { readonly waits: boolean } | null
) => {
  if (work) {
    const settled = status === "blank" || status === "saved";
    return WorkDock(h, {
      onEmit: { AskedNewNote: askedNewNote },
      props: { id, waits: work.waits && !settled },
    });
  }
  return status === "trashed"
    ? NoteInTrash(h, { props: { id } })
    : NoteDock(h, {
        onEmit: {
          AskedNewNote: askedNewNote,
          AskedPrivateNote: () => NoteEditorMessage.AskedPrivateNote(),
        },
        props: { id },
      });
};

/**
 * Writes one **Note**, new or existing. It saves by itself. If the text becomes
 * a copy, the same editor gets the copy's ID and keeps its key, so that the
 * caret and the keyboard stay.
 */
export const NoteEditor = Html.component({
  events: NoteEditorEvents,
  message: NoteEditorMessage,
  model: Schema.Null,
  name: "NoteEditor",
  props: Schema.Struct({
    /** Whether it is on screen, and so holds the cursor. */
    active: Schema.Boolean,
    id: Schema.String,
    /**
     * `capture` is the opening screen of a phone. `edit` came from reading and
     * goes back there, and `grid` came from the grid of a computer.
     */
    purpose: Purpose,
    /** A new number, above zero, brings the cursor back to the body. */
    turn: Schema.Number,
    /** `null` on a personal browser. */
    work: Schema.NullOr(
      Schema.Struct({
        /** Whether the next **Note** waits for the server to have this one. */
        waits: Schema.Boolean,
      })
    ),
  }),
  queries: {
    status: { args: ({ props }) => ({ id: props.id }), query: NoteSaveStatus },
    trouble: { args: ({ props }) => ({ id: props.id }), query: NoteTrouble },
    waiting: { args: ({ props }) => ({ id: props.id }), query: WaitingNotes },
  },
  reads: { keeping: Keeping },
})
  .make({
    init: () => null,
    subscriptions: ({ props }) =>
      props.active
        ? [
            HtmlSubscription.shortcuts([
              {
                key: "Enter",
                message: NoteEditorMessage.AskedNewNote({ by: "keys" }),
                mod: true,
                whileTyping: true,
              },
            ]),
          ]
        : [],
    update: {
      AskedNewNote: ($, { by }) =>
        $.emit(NoteEditorEvents.AskedNewNote({ by })),
      AskedPrivateNote: ($) => $.emit(NoteEditorEvents.AskedPrivateNote()),
    },
    view: (h) => {
      const { active, id, purpose, turn, work } = h.props;
      const status = AsyncResult.match(h.queries.status, {
        onFailure: () => "blank" as const,
        onInitial: () => "blank" as const,
        onSuccess: ({ value }) => value,
      });
      const { atRisk, others } = AsyncResult.match(h.queries.waiting, {
        onFailure: () => ({ atRisk: false, others: 0 }),
        onInitial: () => ({ atRisk: false, others: 0 }),
        onSuccess: ({ value }) => value,
      });
      const trouble = AsyncResult.getOrElse(h.queries.trouble, () => null);
      const { notes: kept, outcome } = h.reads.keeping;
      const back = wayBack(purpose, id);
      const refusal = refusalOf(status);
      const blank = status === "blank";
      const mark = outcome ?? (others > 0 ? "pending" : null);
      const news =
        outcome === "kept"
          ? text.keptNotes(kept)
          : newsOf(others, trouble === "slow");

      return h.form
        .on("submit", () => undefined, { preventDefault: "always" })
        .class("@container flex min-h-0 flex-1 flex-col")
        .children(
          h.h1.class("sr-only").children(text.writing),
          h.header
            .class(
              "flex h-15 flex-none items-center gap-1.5 pr-2.5 pl-3.5 md:mt-2 md:h-13 md:pr-4 md:pl-14"
            )
            .children(
              back
                ? h.a
                    .attrs({ "aria-label": back.label, href: back.href })
                    .class(
                      "press grid size-tap flex-none place-items-center rounded-xl text-text md:hidden"
                    )
                    .children(Icon(h, "back"))
                : h.div
                    .class(
                      "flex-none md:hidden",
                      // Large text on a small phone needs the room for words.
                      !(blank && news === undefined) && "@max-[18rem]:hidden"
                    )
                    .children(
                      PingoMenu(h, {
                        props: {
                          named:
                            blank && (news === undefined || outcome === "kept"),
                          noteId: id,
                          shown: active,
                          spare: blank,
                        },
                      })
                    ),
              blank &&
                outcome === "kept" &&
                h.span
                  .class("text-accent max-md:hidden")
                  .children(Icon(h, "check")),
              h.span
                .attr("role", "status")
                .class(
                  "min-w-0 text-sm text-soft leading-tight",
                  // The mark on "Notas" already shows it on a phone.
                  blank && outcome === "kept" && "max-md:sr-only"
                )
                .children(blank ? news : wordsOf(status)),
              h.a
                .attr("href", AppRoute.Notes.href())
                .class(
                  "press ml-auto flex h-11.5 flex-none items-center gap-2 rounded-xl px-2.5 text-[0.9375rem] text-text md:hidden"
                )
                .children(
                  h.span
                    .attrs({ "data-mark": mark ?? "none", "data-plane": "to" })
                    .class("group relative size-5 flex-none")
                    .children(
                      (
                        [
                          ["list", "none", ""],
                          ["check", "kept", "text-accent"],
                          ["clock", "pending", "text-notice"],
                        ] as const
                      ).map(([icon, shownFor, color]) =>
                        h.span
                          .key(icon)
                          .class(
                            "absolute inset-0 transition duration-swap ease-out motion-reduce:transition-none",
                            color,
                            (mark ?? "none") === shownFor
                              ? "opacity-100"
                              : "scale-90 opacity-0"
                          )
                          .children(Icon(h, icon))
                      )
                    ),
                  h.span.class("@max-[18rem]:sr-only").children(text.notes)
                ),
              back &&
                h.a
                  .attr("href", back.href)
                  .class(
                    "press ml-auto flex min-h-10 items-center rounded-xl bg-control px-4 font-semibold text-fg max-md:hidden"
                  )
                  .children(text.done)
            ),
          h.div
            .class(
              // Scrolls only when large text leaves no room for two lines of body.
              "relative flex min-h-10 flex-1 flex-col overflow-y-auto overflow-x-hidden px-5.5 pt-3 [scrollbar-width:none] md:px-14 md:pt-3.5"
            )
            .children(
              h.textarea
                .key("title")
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
                .onMount(NoteField({ field: "title", focus: 0, id })),
              h.div
                .class(
                  "relative flex min-h-14 w-full max-w-160 flex-1 flex-col"
                )
                .children(
                  h.textarea
                    .key("body")
                    .attrs({
                      "aria-label": text.body,
                      autocomplete: "off",
                      "data-plane": "from",
                      name: "body",
                      placeholder: text.bodyHint,
                    })
                    .class(
                      "min-h-0 w-full flex-1 resize-none pb-3 text-lg leading-7 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:text-[1.0625rem] md:leading-6.75"
                    )
                    .onMount(
                      NoteField({ field: "body", focus: active ? turn : 0, id })
                    ),
                  goToEnd(h)
                ),
              status !== "trashed" &&
                LabelsButton(h, { props: { id, look: "below" } }),
              purpose === "capture" &&
                blank &&
                h.div
                  .class(
                    // Clips the plane where it leaves by one side and returns.
                    "pointer-events-none absolute inset-0 overflow-hidden [@media(height<34rem)]:hidden md:hidden"
                  )
                  .children(
                    h.div
                      .class("absolute inset-x-5.5 bottom-9")
                      .children(
                        PingoFlight(h, h.id("flight"), { shown: active })
                      )
                  )
            ),
          // With large text they never take the place of the text and of **+**:
          // they are the only part that gives way, and scroll.
          h.div.class("max-h-1/2 min-h-0 overflow-y-auto").children(
            work
              ? Preserved(h, { props: { id } })
              : BothVersions(h, { props: { id } }),
            refusal &&
              RefusedNote(h, {
                props: { atWork: work !== null, id, reason: refusal },
              }),
            atRisk && DeviceNotice(h, { props: { id } }),
            trouble === "unreachable" &&
              !atRisk &&
              OfflineNotice(h, { props: { id } })
          ),
          under(h, id, status, work)
        );
    },
  })
  .pipe(
    Component.provide([
      NoteSaveStatus.layer,
      NoteTrouble.layer,
      WaitingNotes.layer,
    ])
  );
