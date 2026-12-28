import { Layer, Schema } from "effect";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { SignOut } from "#browsers/sign-out";
import { SignOutNow } from "#browsers/sign-out-now";
import { Celebration } from "#celebration";
import { Focus } from "#focus/focus";
import type { Over } from "#grid/desk";
import { Desk } from "#grid/desk";
import { LetGo } from "#let-go";
import { MovingPingo } from "#mascot/face";
import { CopyNotice } from "#notes/copy-notice";
import { Deliveries } from "#notes/deliveries";
import { FocusReader } from "#notes/focus-reader";
import { AwaitAnswer, Keeping, keeping, NewNoteBy } from "#notes/keeping";
import { LateText } from "#notes/late-text";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { NewNoteButton } from "#notes/new-note-button";
import { NoteEditor } from "#notes/note-editor";
import { NoteReader } from "#notes/note-reader";
import type { NoteBook } from "#notes/note-sync";
import { NoteSync } from "#notes/note-sync";
import { unsentIn } from "#notes/send-unsent";
import { isEmpty } from "#notes/start-note";
import { Visit } from "#notes/visit";
import { Whereabouts } from "#notes/whereabouts";
import { AppRoute } from "#routes";
import { Search } from "#search/search";
import { SearchButton } from "#search/search-button";
import { SearchView } from "#search/search-view";
import { Server } from "#server";
import { listOf, text, timeOf, untilOf } from "#text";
import { Toast, ToastView, toast } from "#toast";
import { Undo } from "#undo";
import { Leave } from "#way-out";
import { LeftTexts } from "./left-texts.ts";
import { StartAtWork } from "./start-at-work.ts";
import { UnsentPill } from "./unsent-pill.ts";

const WorkMessage = UiSchema.TaggedEnum({
  /** **+** or its shortcut. `leaving` is the **Note** being written, if any. */
  AskedNewNote: { by: NewNoteBy, leaving: Schema.NullOr(Schema.String) },
  ChangedRoute: { route: AppRoute },
  ClickedSignOut: {},
  /** Closes the **Note** open over the grid. */
  Closed: {},
  ClosedSignOut: {},
  /** The text of this one has to get to the server before another starts. */
  HeldBack: { id: Schema.String },
  StartedNote: {
    by: NewNoteBy,
    id: Schema.String,
    left: Schema.NullOr(Schema.String),
  },
  /** `null` once it is on its way out. Otherwise why it is not, in words. */
  TriedSignOut: { problem: Schema.NullOr(Schema.String) },
});

const Navigation = Router.navigable(AppRoute);

/** The **Note** open over the grid. */
const openOn = (route: typeof AppRoute.Type) =>
  route._tag === "EditNote" || route._tag === "ReadNote"
    ? { id: route.params.id, writing: route._tag === "EditNote" }
    : null;

const follow = (route: typeof AppRoute.Type) => {
  const open = openOn(route);
  if (!open) {
    return [];
  }
  const { id, writing } = open;
  return [
    Visit.make({ id, kind: writing ? "edit" : "read" }).pipe(Command.asNoop),
    // The text area takes it by itself.
    ...(writing ? [] : [FocusReader.make({ id }).pipe(Command.asNoop)]),
  ];
};

const services = Layer.mergeAll(
  AwaitAnswer.layer,
  Deliveries.layer,
  LateText.layer,
  Leave.layer,
  LetGo.layer,
  LiveNotes.layer,
  SignOutNow.layer,
  StartAtWork.layer,
  Undo.layer,
  Visit.layer
).pipe(
  Layer.provideMerge(Whereabouts.layer),
  Layer.provideMerge(NoteSync.layer),
  Layer.provideMerge(Server.layer)
);

/** The time is over. Only what was not sent is still here. */
const over = <M>(h: Html.H<M>, hasText: boolean) =>
  h.main.class("flex-1 overflow-y-auto p-6").children(
    h.div
      .class(
        "mx-auto grid min-h-full max-w-160 content-center justify-items-center"
      )
      .children(
        h.div
          .attr("role", "alert")
          .class(hasText ? "w-full" : "max-w-85")
          .children(
            h.h1
              .class("mb-2 font-bold text-2xl text-fg leading-tight")
              .children(text.accessOver),
            h.p.class("text-soft").children(text.accessOverHint)
          ),
        LeftTexts(h, {})
      )
  );

/** The access changed, and nobody knows yet how. */
const checking = <M>(h: Html.H<M>) =>
  h.main
    .class("grid flex-1 place-items-center p-6")
    .children(
      h.p
        .attr("role", "status")
        .class("text-soft")
        .children(text.checkingAccess)
    );

/**
 * What this browser sees and until when, and what can be done from anywhere.
 */
const topBar = (
  h: Html.H<typeof WorkMessage.Type>,
  book: NoteBook | undefined,
  /** The **Note** being written, if any. */
  leaving: string | null,
  leavesNow: boolean
) => {
  const {
    access = "open",
    collections = [],
    complete = false,
    connection = "connecting",
  } = book ?? {};
  const names = listOf(collections.map(({ name }) => name));
  const until = collections[0]?.sharedUntil ?? null;
  const isOpen = access === "open" || access === "ending";
  return h.header
    .class(
      "flex min-h-15 flex-none flex-wrap items-center gap-x-3 border-line border-b px-3.5 max-md:py-1.5"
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
          // Under the buttons, or the names would be a column of words.
          "max-md:order-last max-md:basis-full max-md:pb-1 max-md:empty:hidden",
          access === "ending" ? "text-notice" : "text-soft"
        )
        .children(
          until !== null &&
            (access === "ending"
              ? text.accessEndsAt(names, timeOf(until))
              : text.seesOnly(names, untilOf(until)))
        ),
      isOpen && h.div.class("max-md:ml-auto").children(SearchButton(h, {})),
      isOpen &&
        complete &&
        h.div.class(leaving !== null && "max-md:hidden").children(
          NewNoteButton(
            h,
            WorkMessage.AskedNewNote({
              by: "tap",
              leaving,
            }),
            "bar"
          )
        ),
      isOpen &&
        h.button
          .attr("type", "button")
          .disabled(leavesNow)
          .class(
            "min-h-11 flex-none rounded-xl bg-control px-4 font-semibold text-[0.9375rem] text-fg disabled:opacity-70"
          )
          .on("click", WorkMessage.ClickedSignOut())
          .children(text.signOut)
    );
};

/**
 * The root for a **Restricted Session**: what it may see, and writing there. The
 * server sends and accepts nothing else. This page keeps nothing on the
 * computer, so whatever could lose text waits or asks first.
 */
export const WorkApp = Html.component({
  message: WorkMessage,
  model: Schema.Struct({
    /** The **Note** that the next one waits for, since the last **+**. */
    heldBack: Schema.NullOr(Schema.String),
    /** Whether the **Note** being edited was open to read before. */
    reading: Schema.Boolean,
    route: AppRoute,
    signingOut: Schema.Boolean,
  }),
  name: "WorkApp",
  props: Schema.Struct({
    /** Whether a phone let this computer in a moment ago. */
    connected: Schema.Boolean,
    route: AppRoute,
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
  reads: { search: Search },
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) =>
      $.set({
        heldBack: null,
        reading: false,
        route: $.props.route,
        signingOut: false,
      }).run(...follow($.props.route)),
    subscriptions: ({ model }) => [
      Router.subscription(AppRoute, model.route, (route) =>
        WorkMessage.ChangedRoute({ route })
      ),
      // An editor listens for its own.
      ...(model.route._tag === "EditNote"
        ? []
        : [
            HtmlSubscription.shortcuts([
              {
                key: "Enter",
                message: WorkMessage.AskedNewNote({
                  by: "keys",
                  leaving: null,
                }),
                mod: true,
              },
              ...(model.route._tag === "ReadNote"
                ? [{ key: "Escape", message: WorkMessage.Closed() }]
                : []),
            ]),
          ]),
    ],
    update: {
      AskedNewNote: ($, { by, leaving }) => {
        const book = bookOf($.queries.book);
        const untouched = leaving !== null && isEmpty(book?.notes.get(leaving));
        // Before the first answer, nobody knows where a note can go.
        if (!book?.complete || untouched) {
          return $.model;
        }
        return $.evolve({ heldBack: leaving }).run(
          StartAtWork.make().pipe(
            Command.map((answer) =>
              answer._tag === "Started"
                ? WorkMessage.StartedNote({ by, id: answer.id, left: leaving })
                : WorkMessage.HeldBack({ id: answer.id })
            )
          )
        );
      },
      ChangedRoute: ($, { route }) => {
        const [from, to] = [openOn($.model.route), openOn(route)];
        const same = from?.id === to?.id;
        return $.evolve({
          heldBack: same ? $.model.heldBack : null,
          reading: same && ($.model.reading || from?.writing === false),
          route,
        }).run(...follow(route));
      },
      ClickedSignOut: ($) => {
        const book = bookOf($.queries.book);
        return book && unsentIn(book).length > 0
          ? $.evolve({ signingOut: true })
          : $.run(
              SignOutNow.make().pipe(
                Command.map((problem) => WorkMessage.TriedSignOut({ problem }))
              )
            );
      },
      Closed: ($) =>
        $.run(Leave.make({ to: AppRoute.Home.href() }).pipe(Command.asNoop)),
      ClosedSignOut: ($) => $.evolve({ signingOut: false }),
      HeldBack: ($, { id }) => {
        const next = $.evolve({ heldBack: id });
        const open = openOn($.model.route);
        return open?.writing && open.id === id
          ? next
          : next.run(
              Navigation.EditNote.push({ params: { id } }).pipe(Command.asNoop)
            );
      },
      StartedNote: ($, { by, id, left }) => {
        const next = $.evolve({ heldBack: null }).run(
          Navigation.EditNote.push({ params: { id } }).pipe(Command.asNoop)
        );
        return left === null
          ? next
          : next.send(Keeping, keeping.LeftNote({ by, id: left }));
      },
      TriedSignOut: ($, { problem }) =>
        problem === null
          ? $.model
          : $.send(Toast, toast.Said({ mood: "serious", words: problem })),
    },
    view: (h, { heldBack, reading, route, signingOut }) => {
      const book = bookOf(h.queries.book);
      const access = book?.access ?? "open";
      const open = openOn(route);
      const isOpen = access === "open" || access === "ending";
      // One that is not here, or no longer, says so in the same words.
      const writing = open?.writing === true && book?.notes.has(open.id);
      const shown: Over | null = open && {
        id: open.id,
        label: writing ? text.writing : text.reading,
        takesCursor: true,
        tall: writing === true,
      };
      const editor = (id: string) =>
        NoteEditor(h, {
          key: `edit-${id}`,
          onEmit: {
            AskedNewNote: ({ by }) =>
              WorkMessage.AskedNewNote({ by, leaving: id }),
            // Nothing here is ever paused. See `Whereabouts`.
            AskedPrivateNote: () => undefined,
          },
          props: {
            active: true,
            id,
            onPhone: false,
            purpose: reading ? "edit" : "grid",
            turn: 1,
            work: { waits: heldBack === id },
          },
        });
      return h.div.class("app-height flex flex-col overflow-hidden").children(
        topBar(
          h,
          book,
          writing && open ? open.id : null,
          h.isRunning(SignOutNow)
        ),
        isOpen && UnsentPill(h, { props: { noteId: open?.id ?? null } }),
        access === "over" && over(h, (book?.left.length ?? 0) > 0),
        access === "checking" && checking(h),
        isOpen &&
          Desk(
            h,
            {
              atWork: true,
              // Not over what someone types.
              clickedBeside: writing ? undefined : WorkMessage.Closed(),
              over: shown,
              searching: h.reads.search.open,
            },
            open &&
              (writing
                ? editor(open.id)
                : NoteReader(h, {
                    key: `read-${open.id}`,
                    onEmit: { ThrewAway: () => WorkMessage.Closed() },
                    props: { atWork: true, fromArchive: false, id: open.id },
                  }))
          ),
        isOpen && SearchView(h, { props: { atWork: true } }),
        isOpen &&
          Celebration(h, {
            props: {
              connected: h.props.connected,
              personal: false,
              quiet: open === null && !h.reads.search.open,
            },
          }),
        ToastView(h, {}),
        signingOut &&
          SignOut(h, {
            onEmit: { Closed: () => WorkMessage.ClosedSignOut() },
            props: { atWork: true },
          })
      );
    },
  })
  .pipe(
    Component.provide([CopyNotice, Focus, Keeping, Search, Toast, services])
  );
