import { Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { SignOutNow } from "./browsers/sign-out-now.ts";
import { MovingPingo } from "./mascot/face.ts";
import { CopyNotice } from "./notes/copy-notice.ts";
import { LiveNotes } from "./notes/live-notes.ts";
import { NoteList } from "./notes/note-list.ts";
import { NoteReader } from "./notes/note-reader.ts";
import { NoteSync } from "./notes/note-sync.ts";
import { AppRoute } from "./routes.ts";
import { Search } from "./search/search.ts";
import { SearchButton } from "./search/search-button.ts";
import { SearchView } from "./search/search-view.ts";
import { Server } from "./server.ts";
import { listOf, text, timeOf, untilOf } from "./text.ts";
import { Toast, ToastView } from "./toast.ts";

const WorkMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  ClickedSignOut: {},
  /** On its way out, or not. Either way there is nothing to change here. */
  TriedSignOut: {},
});

const services = LiveNotes.layer.pipe(
  Layer.provideMerge(NoteSync.layer),
  Layer.provideMerge(Server.layer)
);

/**
 * The root for a **Restricted Session**: what it may see, and reading it. The
 * server sends nothing else. This page writes nothing and keeps nothing.
 */
export const WorkApp = Html.component({
  message: WorkMessage,
  model: Schema.Struct({ route: AppRoute }),
  name: "WorkApp",
  props: Schema.Struct({ route: AppRoute }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) => ({ route: $.props.route }),
    subscriptions: ({ model }) => [
      Router.subscription(AppRoute, model.route, (route) =>
        WorkMessage.ChangedRoute({ route })
      ),
    ],
    update: {
      ChangedRoute: ($, { route }) => $.evolve({ route }),
      ClickedSignOut: ($) =>
        $.run(
          SignOutNow.make().pipe(Command.map(() => WorkMessage.TriedSignOut()))
        ),
      TriedSignOut: ($) => $.model,
    },
    view: (h, { route }) => {
      const { access, collections, connection } = AsyncResult.getOrElse(
        h.queries.book,
        () => ({
          access: "open" as const,
          collections: [],
          connection: "connecting" as const,
        })
      );
      const names = listOf(collections.map(({ name }) => name));
      const until = collections[0]?.sharedUntil ?? null;
      const reading = route._tag === "ReadNote" ? route.params.id : null;
      return h.div.class("app-height flex flex-col overflow-hidden").children(
        h.header
          .class(
            "flex min-h-15 flex-none items-center gap-3 border-line border-b px-3.5"
          )
          .children(
            h.span.class("size-10 flex-none").children(
              MovingPingo(h, h.id("brand"), {
                // The list says it in words, with the way to try again.
                holds: connection === "lost" ? "waiting" : null,
                part: "header",
              })
            ),
            h.p
              .attr("role", "status")
              .class(
                "min-w-0 flex-1 text-pretty text-[0.9375rem] leading-5",
                access === "ending" ? "text-notice" : "text-soft"
              )
              .children(
                until !== null &&
                  (access === "ending"
                    ? text.accessEndsAt(names, timeOf(until))
                    : text.seesOnly(names, untilOf(until)))
              ),
            access !== "over" && SearchButton(h, {}),
            h.button
              .attr("type", "button")
              .disabled(h.isRunning(SignOutNow))
              .class(
                "min-h-11 flex-none rounded-xl bg-control px-4 font-semibold text-[0.9375rem] text-fg disabled:opacity-60"
              )
              .on("click", WorkMessage.ClickedSignOut())
              .children(text.signOut)
          ),
        access === "over"
          ? h.main
              .class("grid flex-1 content-center justify-items-center p-6")
              .children(
                h.div
                  .attr("role", "alert")
                  .class("max-w-85")
                  .children(
                    h.h1
                      .class("mb-2 font-bold text-2xl text-fg leading-tight")
                      .children(text.accessOver),
                    h.p.class("text-soft").children(text.accessOverHint)
                  )
              )
          : h.main
              .class(
                "relative min-h-0 flex-1 md:grid md:grid-cols-[23.25rem_minmax(0,1fr)]"
              )
              .children(
                h.div
                  .class(
                    "flex min-h-0 flex-col border-line max-md:absolute max-md:inset-0 md:border-r",
                    reading !== null && "max-md:invisible"
                  )
                  .children(
                    NoteList(h, { props: { open: reading, readOnly: true } })
                  ),
                reading !== null &&
                  h.div
                    .key(reading)
                    .class(
                      "flex min-h-0 flex-col max-md:absolute max-md:inset-0"
                    )
                    .children(
                      NoteReader(h, { props: { id: reading, readOnly: true } })
                    )
              ),
        access !== "over" && SearchView(h, { props: { readOnly: true } }),
        ToastView(h, {})
      );
    },
  })
  .pipe(
    Component.provide([CopyNotice, Search, Toast, services, SignOutNow.layer])
  );
