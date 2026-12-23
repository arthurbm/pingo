import { Effect, Layer, Queue, Schema, Stream } from "effect";
import { Command, Component, Head, Mount, Router, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { ArchiveScreen } from "./archive/archive-screen.ts";
import { AllowWork } from "./browsers/allow-work.ts";
import { ArrivalNotice } from "./browsers/arrival-notice.ts";
import { BrowserList } from "./browsers/browser-list.ts";
import { Celebration } from "./celebration.ts";
import { CollectionsScreen } from "./collections/collections-screen.ts";
import { SignInNotice } from "./entry/sign-in-notice.ts";
import { ExportScreen } from "./export/export-screen.ts";
import { Focus } from "./focus/focus.ts";
import type { Over } from "./grid/desk.ts";
import { Desk } from "./grid/desk.ts";
import { LabelsScreen } from "./labels/labels-screen.ts";
import { LetGo } from "./let-go.ts";
import { menuScreen } from "./menu-screen.ts";
import { millisOf } from "./motion.ts";
import { CopyPill } from "./notes/both-versions.ts";
import { CopyNotice } from "./notes/copy-notice.ts";
import { Deliveries } from "./notes/deliveries.ts";
import { FocusReader } from "./notes/focus-reader.ts";
import { AwaitAnswer, Keeping, keeping, NewNoteBy } from "./notes/keeping.ts";
import { PHONE, situation } from "./notes/last-place.ts";
import { LateText } from "./notes/late-text.ts";
import { LiveNotes } from "./notes/live-notes.ts";
import { NewNoteButton } from "./notes/new-note-button.ts";
import { NoteEditor } from "./notes/note-editor.ts";
import { NoteList } from "./notes/note-list.ts";
import { NoteReader } from "./notes/note-reader.ts";
import { NoteSync } from "./notes/note-sync.ts";
import { PaperPlane } from "./notes/paper-plane.ts";
import { mayTakeSlide } from "./notes/slide.ts";
import { StartNote } from "./notes/start-note.ts";
import { Visit } from "./notes/visit.ts";
import { WatchWriting, WritingNews } from "./notes/watch-writing.ts";
import { Whereabouts } from "./notes/whereabouts.ts";
import { PingoMenu } from "./pingo-menu.ts";
import { AppRoute } from "./routes.ts";
import { Search } from "./search/search.ts";
import { SearchButton } from "./search/search-button.ts";
import { SearchView } from "./search/search-view.ts";
import { Server } from "./server.ts";
import { text } from "./text.ts";
import { Toast, ToastView } from "./toast.ts";
import { TrashScreen } from "./trash/trash-screen.ts";
import { Undo } from "./undo.ts";

const AppMessage = UiSchema.TaggedEnum({
  /**
   * A new private **Note** in place of the one before an absence: that was too
   * long ago, or the person chose so.
   */
  AskedFreshNote: {},
  /** **+** or its shortcut. `leaving` is the **Note** being written, if any. */
  AskedNewNote: { by: NewNoteBy, leaving: Schema.NullOr(Schema.String) },
  ChangedLayout: { onPhone: Schema.Boolean },
  ChangedRoute: {
    route: AppRoute,
    /** Whether a **Note** may slide over the list, or back. */
    slides: Schema.Boolean,
  },
  /** The **Note** that slid away is out of sight. */
  Landed: {},
  /** Closes what a computer has open over the grid. */
  Closed: {},
  StartedNote: {
    /** `null` when it takes the place of the one before an absence. */
    by: Schema.NullOr(NewNoteBy),
    captureId: Schema.String,
    left: Schema.NullOr(Schema.String),
  },
  /** The open **Note** went to **Trash** or the archive. */
  ThrewAway: {},
  WritingChanged: { news: WritingNews },
});

const Navigation = Router.navigable(AppRoute);

/** Waits for the slide, and a little more for a busy phone. */
const Land = Command.make("LandSlide", { mode: "switch" }, () =>
  Effect.suspend(() => Effect.sleep(millisOf("move") + 60)).pipe(
    Effect.as(AppMessage.Landed())
  )
);

/** Hears that the person is back after too long to go on with the same note. */
const WatchReturns = Mount.makeStream("WatchReturns", {}, () =>
  Stream.unwrap(
    Effect.map(Whereabouts, ({ onReturn }) =>
      Stream.callback<typeof AppMessage.Type>((queue) =>
        Effect.acquireRelease(
          Effect.sync(() =>
            onReturn((what) => {
              if (what === "fresh") {
                Queue.offerUnsafe(queue, AppMessage.AskedFreshNote());
              }
            })
          ),
          (stop) => Effect.sync(stop)
        )
      )
    )
  )
);

/** The **Note** on screen. The list keeps the opening editor's. */
const placeOf = (route: typeof AppRoute.Type, captureId: string) => {
  switch (route._tag) {
    case "EditNote":
      return { id: route.params.id, kind: "edit" as const };
    case "ReadNote":
      return { id: route.params.id, kind: "read" as const };
    default:
      return { id: captureId, kind: "capture" as const };
  }
};

/**
 * Where the panes of a phone go: one fills the screen, over the others. A
 * hidden pane stays in place, so it keeps its scroll position and caret, but
 * cannot be reached.
 */
const pane = "absolute inset-0 flex flex-col bg-bg";
const hidden = "invisible";

/** The **Note** being written, if any. A computer has no opening editor. */
const writingOn = (
  route: typeof AppRoute.Type,
  captureId: string,
  onPhone: boolean
) => {
  if (route._tag === "EditNote") {
    return route.params.id;
  }
  return onPhone && route._tag === "Capture" ? captureId : null;
};

/** What a computer shows over the grid at this address. */
const overOn = (route: typeof AppRoute.Type): Over | null => {
  switch (route._tag) {
    case "Capture":
    case "Notes":
      return null;
    case "EditNote":
      return {
        id: route.params.id,
        label: text.writing,
        takesCursor: true,
        tall: true,
      };
    case "ReadNote":
      return {
        id: route.params.id,
        label: text.reading,
        takesCursor: true,
        tall: false,
      };
    case "Allow":
    case "AllowRequest":
      return {
        id: route._tag,
        label: text.allowWork,
        takesCursor: route._tag === "Allow",
        tall: false,
      };
    default:
      return {
        id: route._tag,
        label: {
          Archive: text.archive,
          Browsers: text.browsers,
          Collections: text.collections,
          Export: text.exportNotes,
          Labels: text.labels,
          NotFound: text.notFound,
          Trash: text.trash,
        }[route._tag],
        takesCursor: false,
        tall: false,
      };
  }
};

/** On a computer the cursor follows what opens over the grid. */
const follow = (route: typeof AppRoute.Type, onPhone: boolean) => {
  const over = overOn(route);
  // These two have a field that takes it by itself.
  const typing = route._tag === "EditNote" || route._tag === "Allow";
  return onPhone || over === null || typing
    ? []
    : [FocusReader.make({ id: over.id }).pipe(Command.asNoop)];
};

/** The editor that each copy took over, by its key. */
type Renamed = Readonly<Record<string, string>>;

/** The key of an editor. It stays when the text in it becomes a copy. */
const keyOf = (renamed: Renamed, id: string) =>
  renamed[id] ??
  // The first editor of this **Note** holds its copy now.
  (Object.values(renamed).includes(id) ? `again-${id}` : id);

/**
 * A **Note** slides over the phone's list, which moves a little too. These are
 * states and not steps, so going back halfway turns around from there.
 */
const slide = {
  behind: "-translate-x-[22%]",
  gone: "pointer-events-none translate-x-full",
  in: "starting:translate-x-full",
  moves: "transition-[translate,visibility,opacity] duration-move ease-drawer",
};

const services = Layer.mergeAll(
  AwaitAnswer.layer,
  Deliveries.layer,
  LateText.layer,
  LetGo.layer,
  LiveNotes.layer,
  StartNote.layer,
  Undo.layer,
  Visit.layer
).pipe(
  Layer.provideMerge(Whereabouts.layer),
  Layer.provideMerge(NoteSync.layer),
  Layer.provideMerge(Server.layer)
);

/**
 * The root. It follows the URL, arranges the panes and holds the one copy of
 * the notes and the one connection to the server.
 */
export const App = Html.component({
  message: AppMessage,
  model: Schema.Struct({
    /** The **Note** the opening editor writes. */
    captureId: Schema.String,
    /** Whether the open **Note** was reached from the archive. */
    fromArchive: Schema.Boolean,
    /** The **Note** that slides away over the list. */
    leaving: Schema.NullOr(Schema.String),
    onPhone: Schema.Boolean,
    /**
     * The **Note** it wrote before. Its editor stays in place, out of sight,
     * so that focus moves straight from one text area to the next and whatever
     * the keyboard still hands to the old one is saved where it belongs.
     */
    previous: Schema.NullOr(
      Schema.Struct({ id: Schema.String, leaving: Schema.Boolean })
    ),
    /** Whether the **Note** being edited was open to read before. */
    reading: Schema.Boolean,
    /** See `keyOf`. */
    renamed: Schema.Record(Schema.String, Schema.String),
    route: AppRoute,
    /** Whether the list and a **Note** slide. False after any other move. */
    slides: Schema.Boolean,
    /** Grows each time the opening editor should take the cursor. */
    turn: Schema.Number,
  }),
  name: "App",
  props: Schema.Struct({ captureId: Schema.String, route: AppRoute }),
  reads: { search: Search },
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) => {
      const { captureId, route } = $.props;
      const { onPhone } = situation(0);
      return $.set({
        captureId,
        fromArchive: false,
        leaving: null,
        onPhone,
        previous: null,
        reading: false,
        renamed: {},
        route,
        slides: false,
        turn: 1,
      }).run(Visit.make(placeOf(route, captureId)), ...follow(route, onPhone));
    },
    subscriptions: ({ model }) => [
      Router.subscription(AppRoute, model.route, (route) =>
        AppMessage.ChangedRoute({ route, slides: mayTakeSlide() })
      ),
      HtmlSubscription.onMediaQuery(PHONE, (onPhone) =>
        AppMessage.ChangedLayout({ onPhone })
      ),
      // An editor listens for its own.
      ...(model.onPhone || model.route._tag === "EditNote"
        ? []
        : [
            HtmlSubscription.shortcuts([
              {
                key: "Enter",
                message: AppMessage.AskedNewNote({ by: "keys", leaving: null }),
                mod: true,
              },
              ...(overOn(model.route) === null
                ? []
                : [
                    {
                      key: "Escape",
                      message: AppMessage.Closed(),
                      // The code of a work computer is typed in one of them.
                      whileTyping: true,
                    },
                  ]),
            ]),
          ]),
    ],
    update: {
      AskedNewNote: ($, { by, leaving }) =>
        $.run(
          StartNote.make({ captureId: $.model.captureId, leaving }).pipe(
            Command.map((started) => AppMessage.StartedNote({ by, ...started }))
          )
        ),
      ChangedLayout: ($, { onPhone }) => {
        const { captureId: id, onPhone: before, reading, route } = $.model;
        const next = $.evolve({ leaving: null, onPhone, slides: false });
        // It also tells how the page opened, which changes nothing.
        if (onPhone === before) {
          return next;
        }
        // A phone turned on its side has room for the grid. What it was writing
        // stays open over it, and turning back gives the opening editor again.
        if (route._tag === "Capture" && !onPhone) {
          const params = { id };
          return $.evolve({
            leaving: null,
            onPhone,
            previous: null,
            reading: false,
            route: AppRoute.EditNote({ params }),
            slides: false,
          }).run(Navigation.EditNote.replace({ params }).pipe(Command.asNoop));
        }
        return route._tag === "EditNote" && route.params.id === id && !reading
          ? next.run(Navigation.Capture.replace().pipe(Command.asNoop))
          : next;
      },
      ChangedRoute: ($, { route, slides: may }) => {
        const { captureId, onPhone, reading, route: from } = $.model;
        const same = overOn(from)?.id === overOn(route)?.id;
        const opens = from._tag === "Notes" && route._tag === "ReadNote";
        const closes = from._tag === "ReadNote" && route._tag === "Notes";
        const slides = onPhone && may && (opens || closes);
        const next = $.evolve({
          fromArchive: from._tag === "Archive" || (same && $.model.fromArchive),
          leaving: slides && closes ? from.params.id : null,
          previous: (previous) =>
            onPhone || route._tag === "EditNote" ? previous : null,
          reading: same && (reading || from._tag === "ReadNote"),
          route,
          slides,
        }).run(
          Visit.make(placeOf(route, captureId)),
          ...follow(route, onPhone)
        );
        return slides && closes ? next.run(Land.make()) : next;
      },
      Closed: ($) =>
        $.run(
          ($.model.fromArchive ? Navigation.Archive : Navigation.Notes)
            .push()
            .pipe(Command.asNoop)
        ),
      Landed: ($) =>
        // It may be open again by now, and then nothing leaves.
        $.evolve({ leaving: null }),
      AskedFreshNote: ($) =>
        $.run(
          StartNote.make({
            captureId: $.model.captureId,
            leaving: null,
          }).pipe(
            Command.map((started) =>
              AppMessage.StartedNote({ by: null, ...started })
            )
          )
        ),
      StartedNote: ($, { by, captureId, left }) => {
        const { captureId: before, onPhone, previous, route } = $.model;
        const writing = writingOn(route, before, onPhone);
        const behind = onPhone ? before : writing;
        const editing = AppRoute.EditNote({ params: { id: captureId } });
        const next = $.evolve({
          captureId,
          previous:
            behind === null || behind === captureId
              ? previous
              : {
                  id: behind,
                  leaving: onPhone && by === "tap" && left === before,
                },
          reading: false,
          // The next editor takes the cursor in the same step, so that no key
          // falls between the two.
          route: onPhone ? route : editing,
          turn: (turn) => turn + 1,
        }).run(
          Visit.make({ id: captureId, kind: onPhone ? "capture" : "edit" })
        );
        const told =
          left !== null && by !== null
            ? next.send(Keeping, keeping.LeftNote({ by, id: left }))
            : next;
        if (onPhone) {
          return route._tag === "Capture"
            ? told
            : told.run(Navigation.Capture.push().pipe(Command.asNoop));
        }
        return writing === captureId
          ? told
          : told.run(
              Navigation.EditNote.push({ params: { id: captureId } }).pipe(
                Command.asNoop
              )
            );
      },
      // Going back leads to what was open before, not to an open **Trash**.
      ThrewAway: ($) =>
        $.run(
          ($.model.fromArchive ? Navigation.Archive : Navigation.Notes)
            .replace()
            .pipe(Command.asNoop)
        ),
      WritingChanged: ($, { news }) => {
        const { captureId, previous, renamed, route } = $.model;
        if (news._tag === "LostCapture") {
          const { fresh, id } = news;
          if (id !== captureId) {
            return $.model;
          }
          const next = $.evolve({
            captureId: fresh,
            previous: null,
            turn: (turn) => turn + 1,
          });
          return route._tag === "Capture"
            ? next.run(Visit.make(placeOf(route, fresh)))
            : next;
        }
        const { copy, of } = news;
        const editing = route._tag === "EditNote" && route.params.id === of;
        const params = { id: copy };
        const next = $.evolve({
          captureId: captureId === of ? copy : captureId,
          previous: previous?.id === of ? { ...previous, id: copy } : previous,
          renamed: { ...renamed, [copy]: keyOf(renamed, of) },
          route: editing ? AppRoute.EditNote({ params }) : route,
        });
        return editing
          ? next.run(
              Navigation.EditNote.replace({ params }).pipe(Command.asNoop)
            )
          : next;
      },
    },
    view: (h, model) => {
      const {
        captureId,
        fromArchive,
        onPhone,
        previous,
        reading,
        renamed,
        route,
        turn,
      } = model;
      const capturing = route._tag === "Capture";
      const listing = route._tag === "Notes";

      const editor = (
        id: string,
        purpose: "capture" | "edit" | "grid",
        active: boolean,
        /** Grows to bring the cursor back. */
        asked: number
      ) =>
        NoteEditor(h, {
          // The same **Note** can also be in the opening editor.
          key: `${purpose === "capture" ? "" : "over-"}${keyOf(renamed, id)}`,
          onEmit: {
            AskedNewNote: ({ by }) =>
              AppMessage.AskedNewNote({ by, leaving: id }),
            AskedPrivateNote: () => AppMessage.AskedFreshNote(),
          },
          props: { active, id, purpose, turn: asked, work: null },
        });
      const reader = (id: string) =>
        NoteReader(h, {
          onEmit: { ThrewAway: () => AppMessage.ThrewAway() },
          props: { atWork: false, fromArchive, id },
        });

      const allowing = (close: string) =>
        (route._tag === "Allow" || route._tag === "AllowRequest") &&
        AllowWork(h, {
          props: {
            close,
            id: route._tag === "AllowRequest" ? route.params.id : null,
          },
        });

      /** The screens of the menu that need nothing but a way back. */
      const menuScreens = (close: string) => [
        ...(route._tag === "Archive"
          ? [ArchiveScreen(h, { props: { close } })]
          : []),
        ...(route._tag === "Export"
          ? [ExportScreen(h, { props: { close } })]
          : []),
        ...(route._tag === "Labels"
          ? [LabelsScreen(h, { props: { close } })]
          : []),
      ];

      const phone = () => {
        const editors = [
          ...(previous ? [{ ...previous, current: false }] : []),
          { current: true, id: captureId, leaving: false },
        ];
        const { leaving, slides } = model;
        const open = route._tag === "ReadNote" ? route.params.id : null;
        const readers = [...new Set([leaving, open])].filter(
          (id) => id !== null
        );
        return h.main.class("relative min-h-0 flex-1").children(
          h.div
            .class(
              pane,
              !listing && hidden,
              slides && slide.moves,
              open !== null && slide.behind
            )
            .children(NoteList(h, {})),
          h.div
            .attr("aria-hidden", "true")
            .class(
              "pointer-events-none absolute inset-0 bg-shade",
              slides && slide.moves,
              open === null && "invisible opacity-0"
            ),
          editors.map(({ current, id, leaving: flies }) =>
            h.div
              .key(keyOf(renamed, id))
              .attr("aria-hidden", current ? undefined : "true")
              .class(
                pane,
                flies && "leaving",
                current && previous?.leaving && "arriving",
                !(current && capturing) && hidden
              )
              .children(editor(id, "capture", current && capturing, turn))
          ),
          readers.map((id) =>
            h.div
              .key(`read-${id}`)
              .attr("inert", id === open ? undefined : "")
              .class(
                pane,
                slides && `${slide.moves} ${slide.in}`,
                id !== open && slide.gone
              )
              .children(reader(id))
          ),
          route._tag === "EditNote" &&
            h.div
              .key(`over-${keyOf(renamed, route.params.id)}`)
              .class(pane)
              .children(editor(route.params.id, "edit", true, 1)),
          (route._tag === "Allow" || route._tag === "AllowRequest") &&
            h.div
              .key(AppRoute.printPath(route))
              .class(pane)
              .children(allowing(text.close)),
          menuScreens(text.close).map((screen) =>
            h.div.key(route._tag).class(pane).children(screen)
          ),
          route._tag === "Browsers" &&
            h.div
              .key("browsers")
              .class(pane)
              .children(BrowserList(h, { props: { close: text.close } })),
          route._tag === "Collections" &&
            h.div
              .key("collections")
              .class(pane)
              .children(CollectionsScreen(h, { props: { close: text.close } })),
          route._tag === "Trash" &&
            h.div
              .key("trash")
              .class(pane)
              .children(TrashScreen(h, { props: { close: text.close } })),
          route._tag === "NotFound" &&
            h.div
              .key("not-found")
              .class(pane)
              .children(
                menuScreen(h, { close: text.close, title: text.notFound })
              )
        );
      };

      const written = (id: string) =>
        h.div.class("relative flex min-h-0 flex-1 flex-col").children(
          [...(previous && previous.id !== id ? [previous.id] : []), id].map(
            (each) =>
              h.div
                .key(keyOf(renamed, each))
                .attr("aria-hidden", each === id ? undefined : "true")
                .class("absolute inset-0 flex flex-col", each !== id && hidden)
                .children(
                  editor(each, reading ? "edit" : "grid", each === id, turn)
                )
          )
        );
      return h.div
        .class("app-height flex flex-col overflow-hidden")
        .onMount(WatchReturns())
        .children(
          h.span
            .attr("hidden", "")
            .onMount(
              WatchWriting({ captureId, capturing: onPhone && capturing }).pipe(
                Mount.map((news) => AppMessage.WritingChanged({ news }))
              )
            ),
          SignInNotice(h, {}),
          ArrivalNotice(h, {}),
          CopyPill(h, {
            props: {
              noteId:
                (onPhone && capturing) ||
                route._tag === "EditNote" ||
                route._tag === "ReadNote"
                  ? placeOf(route, captureId).id
                  : null,
            },
          }),
          !onPhone &&
            h.header
              .class(
                "flex min-h-15 flex-none items-center border-line border-b px-3.5"
              )
              .children(
                PingoMenu(h, {
                  props: {
                    named: true,
                    noteId: placeOf(route, captureId).id,
                    shown: true,
                    spare: false,
                  },
                }),
                h.div.class("ml-auto flex items-center gap-2.5").children(
                  SearchButton(h, {}),
                  NewNoteButton(
                    h,
                    AppMessage.AskedNewNote({
                      by: "tap",
                      leaving: writingOn(route, captureId, onPhone),
                    })
                  )
                )
              ),
          onPhone
            ? phone()
            : Desk(
                h,
                {
                  // Not over what someone types or is about to decide.
                  clickedBeside: ["Allow", "AllowRequest", "EditNote"].includes(
                    route._tag
                  )
                    ? undefined
                    : AppMessage.Closed(),
                  over: overOn(route),
                  atWork: false,
                  searching: h.reads.search.open,
                },
                h.div.class("contents").children(
                  route._tag === "ReadNote" && reader(route.params.id),
                  route._tag === "EditNote" && written(route.params.id),
                  allowing(text.backToNotes),
                  ...menuScreens(text.backToNotes),
                  route._tag === "Browsers" &&
                    BrowserList(h, { props: { close: text.backToNotes } }),
                  route._tag === "Collections" &&
                    CollectionsScreen(h, {
                      props: { close: text.backToNotes },
                    }),
                  route._tag === "Trash" &&
                    TrashScreen(h, { props: { close: text.backToNotes } }),
                  route._tag === "NotFound" &&
                    menuScreen(h, {
                      close: text.backToNotes,
                      title: text.notFound,
                    })
                )
              ),
          SearchView(h, { props: { atWork: false } }),
          Celebration(h, {
            props: {
              connected: false,
              personal: true,
              quiet:
                !h.reads.search.open &&
                (onPhone ? listing : overOn(route) === null),
            },
          }),
          ToastView(h, {}),
          PaperPlane(h, {})
        );
    },
  })
  .pipe(
    Component.provide([CopyNotice, Focus, Keeping, Search, Toast, services])
  );
