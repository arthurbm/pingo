import { Layer, Schema } from "effect";
import { Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { SignInNotice } from "./entry/sign-in-notice.ts";
import { CopyNotice, CopyToast } from "./notes/copy-notice.ts";
import { NoteEditor } from "./notes/note-editor.ts";
import { NoteList } from "./notes/note-list.ts";
import { NoteReader } from "./notes/note-reader.ts";
import { NoteSync } from "./notes/note-sync.ts";
import { PingoFace } from "./pingo.ts";
import { AppRoute } from "./routes.ts";
import { Server } from "./server.ts";
import { text } from "./text.ts";

const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } });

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

/**
 * The root. It follows the URL, arranges the panes and holds the one copy of
 * the notes and the one connection to the server.
 */
export const App = Html.component({
  message: AppMessage,
  model: Schema.Struct({
    /** The **Note** the opening editor writes. */
    captureId: Schema.String,
    route: AppRoute,
  }),
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) => ({ captureId: crypto.randomUUID(), route: $.props.route }),
    subscriptions: ({ model }) => [
      Router.subscription(AppRoute, model.route, (route) =>
        AppMessage.ChangedRoute({ route })
      ),
    ],
    update: { ChangedRoute: ($, { route }) => $.evolve({ route }) },
    view: (h, { captureId, route }) => {
      const capturing = route._tag === "Capture";
      const listing = route._tag === "Notes";
      const place = "absolute inset-0 flex flex-col bg-bg";
      return h.div.class("flex h-dvh flex-col overflow-hidden").children(
        SignInNotice(h, {}),
        h.header
          .class(
            "flex h-15 flex-none items-center border-line border-b px-3.5 max-md:hidden"
          )
          .children(
            h.a
              .attrs({
                "aria-label": text.openEditor,
                href: AppRoute.Capture.href(),
              })
              .class(
                "flex items-center gap-1.5 rounded-lg pr-2 font-bold text-[1.1875rem] text-fg"
              )
              .children(
                h.span.class("size-10").children(PingoFace(h, h.id("brand"))),
                "Pingo"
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
                  },
                })
              ),
            h.div.class("max-md:contents md:relative md:min-h-0").children(
              h.div
                .class(
                  place,
                  capturing && pane.shown,
                  listing && pane.hiddenOnPhone,
                  !(capturing || listing) && pane.hidden
                )
                .children(
                  NoteEditor(h, {
                    key: captureId,
                    props: {
                      active: capturing,
                      id: captureId,
                      purpose: "capture",
                    },
                  })
                ),
              route._tag === "ReadNote" &&
                h.div
                  .key(AppRoute.printPath(route))
                  .class(place)
                  .children(NoteReader(h, { props: { id: route.params.id } })),
              route._tag === "EditNote" &&
                h.div
                  .key(AppRoute.printPath(route))
                  .class(place)
                  .children(
                    NoteEditor(h, {
                      props: {
                        active: true,
                        id: route.params.id,
                        purpose: "edit",
                      },
                    })
                  ),
              route._tag === "NotFound" &&
                h.p.class(place, "p-6").children(text.notFound)
            )
          ),
        CopyToast(h, {})
      );
    },
  })
  .pipe(
    Component.provide([
      CopyNotice,
      NoteSync.layer.pipe(Layer.provide(Server.layer)),
    ])
  );
