import { Effect, Layer, Queue, Schema, Stream } from "effect";
import { Command, Component, Head, Mount, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AllowWork } from "./browsers/allow-work.ts";
import { ArrivalNotice } from "./browsers/arrival-notice.ts";
import { BrowserList } from "./browsers/browser-list.ts";
import { SignInNotice } from "./entry/sign-in-notice.ts";
import { CopyNotice } from "./notes/copy-notice.ts";
import { AwaitAnswer, Keeping, keeping, NewNoteBy } from "./notes/keeping.ts";
import { LateText } from "./notes/late-text.ts";
import { NewNoteButton } from "./notes/new-note-button.ts";
import { NoteEditor } from "./notes/note-editor.ts";
import { NoteList } from "./notes/note-list.ts";
import { NoteReader } from "./notes/note-reader.ts";
import { NoteSync } from "./notes/note-sync.ts";
import { PaperPlane } from "./notes/paper-plane.ts";
import { StartNote } from "./notes/start-note.ts";
import { Visit } from "./notes/visit.ts";
import { Whereabouts } from "./notes/whereabouts.ts";
import { PingoMenu } from "./pingo-menu.ts";
import { AppRoute } from "./routes.ts";
import { Search } from "./search/search.ts";
import { SearchButton } from "./search/search-button.ts";
import { SearchView } from "./search/search-view.ts";
import { Server } from "./server.ts";
import { text } from "./text.ts";
import { Toast, ToastView } from "./toast.ts";

const AppMessage = UiSchema.TaggedEnum({
  /**
   * A new private **Note** in place of the one before an absence: that was too
   * long ago, or the person chose so.
   */
  AskedFreshNote: {},
  /** **+** or its shortcut. `leaving` is the **Note** being written, if any. */
  AskedNewNote: { by: NewNoteBy, leaving: Schema.NullOr(Schema.String) },
  ChangedRoute: { route: AppRoute },
  StartedNote: {
    /** `null` when it takes the place of the one before an absence. */
    by: Schema.NullOr(NewNoteBy),
    captureId: Schema.String,
    left: Schema.NullOr(Schema.String),
  },
});

const Navigation = Router.navigable(AppRoute);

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
 * One pane of the screen. A phone shows one at a time, stacked, and a computer
 * shows the list beside another. A hidden pane stays in place, so it keeps its
 * scroll position and caret, but cannot be reached.
 */
const pane = {
  hidden: "invisible",
  hiddenOnPhone: "max-md:invisible",
  shown: "",
};

const services = Layer.mergeAll(
  AwaitAnswer.layer,
  LateText.layer,
  StartNote.layer,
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
    /**
     * The **Note** it wrote before. Its editor stays in place, out of sight,
     * so that focus moves straight from one text area to the next and whatever
     * the keyboard still hands to the old one is saved where it belongs.
     */
    previous: Schema.NullOr(
      Schema.Struct({ id: Schema.String, leaving: Schema.Boolean })
    ),
    route: AppRoute,
    /** Grows each time the opening editor should take the cursor. */
    turn: Schema.Number,
  }),
  name: "App",
  props: Schema.Struct({ captureId: Schema.String, route: AppRoute }),
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) => {
      const { captureId, route } = $.props;
      return $.set({ captureId, previous: null, route, turn: 1 }).run(
        Visit.make(placeOf(route, captureId))
      );
    },
    subscriptions: ({ model }) => [
      Router.subscription(AppRoute, model.route, (route) =>
        AppMessage.ChangedRoute({ route })
      ),
    ],
    update: {
      AskedNewNote: ($, { by, leaving }) =>
        $.run(
          StartNote.make({ captureId: $.model.captureId, leaving }).pipe(
            Command.map((started) => AppMessage.StartedNote({ by, ...started }))
          )
        ),
      ChangedRoute: ($, { route }) =>
        $.evolve({ route }).run(Visit.make(placeOf(route, $.model.captureId))),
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
        const { captureId: before, previous, route } = $.model;
        const next = $.evolve({
          captureId,
          previous:
            captureId === before
              ? previous
              : { id: before, leaving: by === "tap" && left === before },
          turn: (turn) => turn + 1,
        }).run(Visit.make({ id: captureId, kind: "capture" }));
        const told =
          left !== null && by !== null
            ? next.send(Keeping, keeping.LeftNote({ by, id: left }))
            : next;
        return route._tag === "Capture"
          ? told
          : told.run(Navigation.Capture.push().pipe(Command.asNoop));
      },
    },
    view: (h, { captureId, previous, route, turn }) => {
      const capturing = route._tag === "Capture";
      const listing = route._tag === "Notes";
      const place = "absolute inset-0 flex flex-col bg-bg";
      const writing =
        route._tag === "Capture" || route._tag === "EditNote"
          ? placeOf(route, captureId).id
          : null;
      const editors = [
        ...(previous ? [{ ...previous, current: false }] : []),
        { current: true, id: captureId, leaving: false },
      ];
      return h.div
        .class("app-height flex flex-col overflow-hidden")
        .onMount(WatchReturns())
        .children(
          SignInNotice(h, {}),
          ArrivalNotice(h, {}),
          h.header
            .class(
              "flex h-15 flex-none items-center border-line border-b px-3.5 max-md:hidden"
            )
            .children(
              PingoMenu(h, { props: { named: true } }),
              h.div
                .class("ml-auto flex items-center gap-2.5")
                .children(
                  SearchButton(h, {}),
                  NewNoteButton(
                    h,
                    AppMessage.AskedNewNote({ by: "tap", leaving: writing })
                  )
                )
            ),
          h.main
            .class(
              "relative min-h-0 flex-1 md:grid md:grid-cols-[23.25rem_minmax(0,1fr)]"
            )
            .children(
              h.div
                .class(
                  "border-line max-md:absolute max-md:inset-0 max-md:bg-bg md:relative md:border-r",
                  "flex min-h-0 flex-col",
                  listing ? pane.shown : pane.hiddenOnPhone
                )
                .children(
                  NoteList(h, {
                    props: {
                      open:
                        route._tag === "ReadNote" || route._tag === "EditNote"
                          ? route.params.id
                          : null,
                      readOnly: false,
                    },
                  })
                ),
              h.div.class("max-md:contents md:relative md:min-h-0").children(
                editors.map(({ current, id, leaving }) =>
                  h.div
                    .key(id)
                    .attr("aria-hidden", current ? undefined : "true")
                    .class(
                      place,
                      leaving && "leaving",
                      current && previous?.leaving && "arriving",
                      current && capturing && pane.shown,
                      current && listing && pane.hiddenOnPhone,
                      !(current && (capturing || listing)) && pane.hidden
                    )
                    .children(
                      NoteEditor(h, {
                        key: id,
                        onEmit: {
                          AskedNewNote: ({ by }) =>
                            AppMessage.AskedNewNote({ by, leaving: id }),
                          AskedPrivateNote: () => AppMessage.AskedFreshNote(),
                        },
                        props: {
                          active: current && capturing,
                          id,
                          purpose: "capture",
                          turn,
                        },
                      })
                    )
                ),
                route._tag === "ReadNote" &&
                  h.div
                    .key(AppRoute.printPath(route))
                    .class(place)
                    .children(
                      NoteReader(h, {
                        props: { id: route.params.id, readOnly: false },
                      })
                    ),
                route._tag === "EditNote" &&
                  h.div
                    .key(AppRoute.printPath(route))
                    .class(place)
                    .children(
                      NoteEditor(h, {
                        onEmit: {
                          AskedNewNote: ({ by }) =>
                            AppMessage.AskedNewNote({
                              by,
                              leaving: route.params.id,
                            }),
                          AskedPrivateNote: () => AppMessage.AskedFreshNote(),
                        },
                        props: {
                          active: true,
                          id: route.params.id,
                          purpose: "edit",
                          turn: 1,
                        },
                      })
                    ),
                (route._tag === "Allow" || route._tag === "AllowRequest") &&
                  h.div
                    .key(AppRoute.printPath(route))
                    .class(place)
                    .children(
                      AllowWork(h, {
                        props: {
                          id:
                            route._tag === "AllowRequest"
                              ? route.params.id
                              : null,
                        },
                      })
                    ),
                route._tag === "Browsers" &&
                  h.div
                    .key("browsers")
                    .class(place)
                    .children(BrowserList(h, {})),
                route._tag === "NotFound" &&
                  h.p.class(place, "p-6").children(text.notFound)
              )
            ),
          SearchView(h, { props: { readOnly: false } }),
          ToastView(h, {}),
          PaperPlane(h, {})
        );
    },
  })
  .pipe(Component.provide([CopyNotice, Keeping, Search, Toast, services]));
