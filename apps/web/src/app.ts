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
import { idle } from "./idle.ts";
import { LabelsScreen } from "./labels/labels-screen.ts";
import { LetGo } from "./let-go.ts";
import { pingo } from "./mascot/pingo.ts";
import { menuScreen } from "./menu-screen.ts";
import { NewVersion } from "./new-version.ts";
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
import { NoteReader } from "./notes/note-reader.ts";
import { NoteSync } from "./notes/note-sync.ts";
import { OpenNote } from "./notes/open-note.ts";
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
import { SettingsScreen } from "./settings-screen.ts";
import { SlipOnGrid } from "./slip-on-grid.ts";
import { text } from "./text.ts";
import { Toast, ToastView } from "./toast.ts";
import { TrashScreen } from "./trash/trash-screen.ts";
import { Undo } from "./undo.ts";
import { Leave, ListBehind, listBehind, listOn, wayBack } from "./way-out.ts";

const AppMessage = UiSchema.TaggedEnum({
  /** A new private **Note** in place of the one before an absence. */
  AskedFreshNote: {},
  /** **+** or its shortcut. `leaving` is the **Note** being written, if any. */
  AskedNewNote: { by: NewNoteBy, leaving: Schema.NullOr(Schema.String) },
  ChangedLayout: { onPhone: Schema.Boolean },
  ChangedRoute: { route: AppRoute },
  /** Closes what is open over the grid. */
  Closed: {},
  /** The phone was away for too long to go on with the open **Note**. */
  ReturnedLate: {},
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

/** Closes what is open, back to the grid or to the list it came from. */
const leave = (list: typeof ListBehind.Type) =>
  Leave.make({ to: wayBack(list).href }).pipe(Command.asNoop);

/** Only a **Note** that came from a list has anything between it and the grid. */
const slip = (route: typeof AppRoute.Type, list: typeof ListBehind.Type) =>
  list === null && (route._tag === "EditNote" || route._tag === "ReadNote")
    ? [SlipOnGrid.make().pipe(Command.asNoop)]
    : [];

/** Hears that the person is back after too long to go on with the same note. */
const WatchReturns = Mount.makeStream("WatchReturns", {}, () =>
  Stream.unwrap(
    Effect.map(Whereabouts, ({ onReturn }) =>
      Stream.callback<typeof AppMessage.Type>((queue) =>
        Effect.acquireRelease(
          Effect.sync(() =>
            onReturn((what) => {
              if (what === "grid") {
                Queue.offerUnsafe(queue, AppMessage.ReturnedLate());
              }
            })
          ),
          (stop) => Effect.sync(stop)
        )
      )
    )
  )
);

/** Pingo moves once the notes are on the page. Nothing had to wait for him. */
const StartMotion = Mount.make("StartMotion", {}, () =>
  idle.pipe(
    Effect.andThen(Effect.sync(() => pingo.startMotion())),
    Effect.forkScoped,
    Effect.as(Component.noop)
  )
);

/** The **Note** on screen. The grid has the ID of the next one. */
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

/** The **Note** being written, if any. */
const writingOn = (route: typeof AppRoute.Type) =>
  route._tag === "EditNote" ? route.params.id : null;

/** What is open over the grid at this address. It fills a phone. */
const overOn = (route: typeof AppRoute.Type): Over | null => {
  switch (route._tag) {
    case "Home":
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
          Settings: text.settings,
          Trash: text.trash,
        }[route._tag],
        takesCursor: false,
        tall: false,
      };
  }
};

/** The cursor follows what opens over the grid. */
const follow = (route: typeof AppRoute.Type) => {
  const over = overOn(route);
  // These two have a field that takes it by itself.
  const typing = route._tag === "EditNote" || route._tag === "Allow";
  return over === null || typing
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

const services = Layer.mergeAll(
  AwaitAnswer.layer,
  Deliveries.layer,
  LateText.layer,
  Leave.layer,
  LetGo.layer,
  LiveNotes.layer,
  OpenNote.layer,
  SlipOnGrid.layer,
  StartNote.layer,
  Undo.layer,
  Visit.layer
).pipe(
  Layer.provideMerge(Whereabouts.layer),
  Layer.provideMerge(NoteSync.layer),
  Layer.provideMerge(Server.layer)
);

/**
 * The root. It follows the URL, shows the grid with what is open over it and
 * holds the one copy of the notes and the one connection to the server.
 */
export const App = Html.component({
  message: AppMessage,
  model: Schema.Struct({
    /** The ID that the next new **Note** gets. */
    captureId: Schema.String,
    /** The list that the open **Note** was reached from. */
    list: ListBehind,
    onPhone: Schema.Boolean,
    /**
     * The **Note** written before this one. Its editor stays in place, out of sight,
     * so that focus moves straight from one text area to the next and whatever
     * the keyboard still hands to the old one is saved where it belongs.
     */
    previous: Schema.NullOr(Schema.String),
    /** See `keyOf`. */
    renamed: Schema.Record(Schema.String, Schema.String),
    route: AppRoute,
    /** Grows each time the editor should take the cursor. */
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
        list: listBehind(),
        onPhone,
        previous: null,
        renamed: {},
        route,
        turn: 1,
      }).run(Visit.make(placeOf(route, captureId)), ...follow(route));
    },
    subscriptions: ({ model }) => [
      Router.subscription(AppRoute, model.route, (route) =>
        AppMessage.ChangedRoute({ route })
      ),
      HtmlSubscription.onMediaQuery(PHONE, (onPhone) =>
        AppMessage.ChangedLayout({ onPhone })
      ),
      // An editor listens for its own.
      ...(model.route._tag === "EditNote"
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
      ChangedLayout: ($, { onPhone }) => $.evolve({ onPhone }),
      ChangedRoute: ($, { route }) => {
        const { captureId, route: from } = $.model;
        const same = overOn(from)?.id === overOn(route)?.id;
        const list = listOn(from) ?? (same ? $.model.list : null);
        return $.evolve({
          list,
          previous: (previous) => (route._tag === "EditNote" ? previous : null),
          route,
        }).run(
          Visit.make(placeOf(route, captureId)),
          ...slip(route, list),
          ...follow(route)
        );
      },
      Closed: ($) => $.run(leave($.model.list)),
      ReturnedLate: ($) =>
        $.model.route._tag === "EditNote" ? $.run(leave(null)) : $.model,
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
        const { previous, route } = $.model;
        const writing = writingOn(route);
        const params = { id: captureId };
        const next = $.evolve({
          captureId,
          // It is on the grid, wherever the one before it was opened.
          list: null,
          previous:
            writing === null || writing === captureId ? previous : writing,
          // The next editor takes the cursor in the same step, so that no key
          // falls between the two.
          route: AppRoute.EditNote({ params }),
          turn: (turn) => turn + 1,
        }).run(Visit.make({ id: captureId, kind: "edit" }));
        const told =
          left !== null && by !== null
            ? next.send(Keeping, keeping.LeftNote({ by, id: left }))
            : next;
        if (writing === captureId) {
          return told;
        }
        return told.run(
          OpenNote.make({ id: captureId, to: "new" }).pipe(Command.asNoop)
        );
      },
      ThrewAway: ($) => $.run(leave($.model.list)),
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
          return overOn(route) === null
            ? next.run(Visit.make(placeOf(route, fresh)))
            : next;
        }
        const { copy, of } = news;
        const editing = route._tag === "EditNote" && route.params.id === of;
        const params = { id: copy };
        const next = $.evolve({
          captureId: captureId === of ? copy : captureId,
          previous: previous === of ? copy : previous,
          renamed: { ...renamed, [copy]: keyOf(renamed, of) },
          route: editing ? AppRoute.EditNote({ params }) : route,
        });
        return editing
          ? next.run(
              OpenNote.make({ id: copy, to: "edit" }).pipe(Command.asNoop)
            )
          : next;
      },
    },
    view: (h, model) => {
      const { captureId, list, onPhone, previous, renamed, route, turn } =
        model;
      const isGrid = overOn(route) === null;
      const close = text.backToNotes;

      const editor = (id: string, active: boolean) =>
        NoteEditor(h, {
          key: keyOf(renamed, id),
          onEmit: {
            AskedNewNote: ({ by }) =>
              AppMessage.AskedNewNote({ by, leaving: id }),
            AskedPrivateNote: () => AppMessage.AskedFreshNote(),
          },
          props: {
            active,
            id,
            onPhone,
            list,
            turn,
            work: null,
          },
        });
      const reader = (id: string) =>
        NoteReader(h, {
          onEmit: { ThrewAway: () => AppMessage.ThrewAway() },
          props: { atWork: false, id, list },
        });

      const allowing = () =>
        (route._tag === "Allow" || route._tag === "AllowRequest") &&
        AllowWork(h, {
          props: {
            close,
            id: route._tag === "AllowRequest" ? route.params.id : null,
          },
        });

      /** The screens of the menu that need nothing but a way back. */
      const menuScreens = () => [
        ...(route._tag === "Archive"
          ? [ArchiveScreen(h, { props: { close } })]
          : []),
        ...(route._tag === "Export"
          ? [ExportScreen(h, { props: { close } })]
          : []),
        ...(route._tag === "Labels"
          ? [LabelsScreen(h, { props: { close } })]
          : []),
        ...(route._tag === "Settings"
          ? [SettingsScreen(h, { props: { close } })]
          : []),
      ];

      const written = (id: string) =>
        h.div.class("relative flex min-h-0 flex-1 flex-col").children(
          [...(previous !== null && previous !== id ? [previous] : []), id].map(
            (each) =>
              h.div
                .key(keyOf(renamed, each))
                .attr("aria-hidden", each === id ? undefined : "true")
                .class(
                  "absolute inset-0 flex flex-col",
                  each !== id && "invisible"
                )
                .children(editor(each, each === id))
          )
        );
      const startsNote = AppMessage.AskedNewNote({
        by: "tap",
        leaving: writingOn(route),
      });
      const menu = PingoMenu(h, {
        props: {
          named: true,
          noteId: placeOf(route, captureId).id,
          // On a phone he is under what is open.
          shown: isGrid || !onPhone,
          spare: false,
        },
      });
      return h.div
        .class("app-height flex flex-col overflow-hidden")
        .onMount(WatchReturns())
        .children(
          h.span.attr("hidden", "").onMount(StartMotion()),
          h.span
            .attr("hidden", "")
            .onMount(
              WatchWriting({ captureId }).pipe(
                Mount.map((news) => AppMessage.WritingChanged({ news }))
              )
            ),
          SignInNotice(h, {}),
          ArrivalNotice(h, {}),
          CopyPill(h, {
            props: {
              noteId:
                route._tag === "EditNote" || route._tag === "ReadNote"
                  ? route.params.id
                  : null,
            },
          }),
          !onPhone &&
            h.header
              .class(
                "flex min-h-15 flex-none items-center border-line border-b px-3.5"
              )
              .children(
                menu,
                h.div
                  .class("ml-auto flex items-center gap-2.5")
                  .children(
                    SearchButton(h, {}),
                    NewNoteButton(h, startsNote, "bar")
                  )
              ),
          Desk(
            h,
            {
              // What opens over the grid covers these too.
              around: onPhone
                ? {
                    above: h.header
                      .class(
                        "@container flex h-15 flex-none items-center pr-2.5 pl-3.5"
                      )
                      .children(
                        menu,
                        h.div.class("ml-auto").children(SearchButton(h, {}))
                      ),
                    below: NewNoteButton(h, startsNote, "floating"),
                  }
                : undefined,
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
            h.div
              .class("contents")
              .children(
                route._tag === "ReadNote" && reader(route.params.id),
                route._tag === "EditNote" && written(route.params.id),
                allowing(),
                ...menuScreens(),
                route._tag === "Browsers" &&
                  BrowserList(h, { props: { close } }),
                route._tag === "Collections" &&
                  CollectionsScreen(h, { props: { close } }),
                route._tag === "Trash" && TrashScreen(h, { props: { close } }),
                route._tag === "NotFound" &&
                  menuScreen(h, { close, title: text.notFound })
              )
          ),
          SearchView(h, { props: { atWork: false } }),
          Celebration(h, {
            props: {
              connected: false,
              personal: true,
              quiet: !h.reads.search.open && isGrid,
            },
          }),
          ToastView(h, {}),
          NewVersion(h, {
            props: { quiet: !h.reads.search.open && isGrid },
          })
        );
    },
  })
  .pipe(
    Component.provide([CopyNotice, Focus, Keeping, Search, Toast, services])
  );
