import { Effect, Schema } from "effect";
import { Command, Router, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { CoversPingo } from "#mascot/covers";
import { CopyNotice, copyNotice } from "#notes/copy-notice";
import { appearAtOnce } from "#notes/slide";
import { AppRoute } from "#routes";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { GoOn, isEscape, WayBack } from "#way-back";
import { Search, search } from "./search.ts";
import { SearchPanel } from "./search-panel.ts";

const SearchViewMessage = UiSchema.TaggedEnum({
  Closed: {},
  Copied: {},
  FailedCopy: { id: Schema.String },
  Opened: { id: Schema.String },
  PressedShortcut: {},
});

const nextFrame = Effect.callback<void>((resume) => {
  const frame = requestAnimationFrame(() => resume(Effect.void));
  return Effect.sync(() => cancelAnimationFrame(frame));
});

/** Puts the cursor in the opened **Note**, to scroll or read it by keyboard. */
const FocusReader = Command.make(
  "FocusReader",
  { args: { id: Schema.String } },
  ({ id }) =>
    // The reader is drawn a few frames after the address changes.
    Effect.gen(function* () {
      let reader: HTMLElement | null = null;
      while (!reader) {
        yield* nextFrame;
        reader = document.querySelector(`[data-scroller="${CSS.escape(id)}"]`);
      }
      reader.focus({ preventScroll: true });
    }).pipe(Effect.timeoutOption("1 second"))
);

/** Whoever searches wants the text, not a way through the list. */
const AppearAtOnce = Command.make("AppearAtOnce", {}, () =>
  Effect.sync(appearAtOnce)
)
  .make()
  .pipe(Command.asNoop);

const goOn = GoOn.make().pipe(Command.asNoop);
const Navigation = Router.navigable(AppRoute);

/**
 * The search over everything else, and the shortcut that opens it wherever the
 * cursor is. The app hosts it once. Closing gives the cursor back.
 */
export const SearchView = Html.component({
  message: SearchViewMessage,
  model: Schema.Null,
  name: "SearchView",
  props: Schema.Struct({ readOnly: Schema.Boolean }),
  reads: { search: Search },
}).make({
  init: () => null,
  subscriptions: () => [
    HtmlSubscription.shortcuts([
      {
        key: "k",
        message: SearchViewMessage.PressedShortcut(),
        mod: true,
        shift: false,
        whileModal: true,
        whileTyping: true,
      },
    ]),
  ],
  update: {
    Closed: ($) => $.send(Search, search.Closed()),
    Copied: ($) =>
      $.send(Search, search.Closed())
        .send(CopyNotice, copyNotice.Copied())
        .send(Toast, toast.Said({ mood: "wink", words: text.copied })),
    FailedCopy: ($, { id }) =>
      $.send(Search, search.Closed())
        .send(CopyNotice, copyNotice.FailedCopy({ id }))
        .send(Toast, toast.Withdrawn())
        .run(
          goOn,
          AppearAtOnce,
          Navigation.ReadNote.push({ params: { id } }).pipe(Command.asNoop)
        ),
    Opened: ($, { id }) =>
      $.send(Search, search.Closed()).run(
        goOn,
        AppearAtOnce,
        Navigation.ReadNote.push({ params: { id } }).pipe(Command.asNoop),
        FocusReader.make({ id }).pipe(Command.asNoop)
      ),
    PressedShortcut: ($) =>
      $.reads.search.open
        ? $.send(Search, search.Closed())
        : $.send(Search, search.Asked()),
  },
  view: (h) => {
    const { open, turn } = h.reads.search;
    return Dialog(h, {
      onEmit: {
        RequestedClose: () => SearchViewMessage.Closed(),
        RequestedOpen: () => undefined,
        Settled: () => undefined,
      },
      props: { finalFocus: false, open },
      view: (dialog) =>
        h.div
          .onMount(WayBack({ open }))
          .on("keydown", (event) =>
            isEscape(event) ? SearchViewMessage.Closed() : undefined
          )
          .children(
            dialog.portal(h.div)?.children(
              dialog.backdrop(h.div.class("fixed inset-0 bg-[#000a]")),
              dialog
                .viewport(
                  h.div.class(
                    "fixed inset-0 flex items-start justify-center md:p-4 md:pt-18"
                  )
                )
                .children(
                  dialog
                    .popup(
                      h.div.class(
                        "flex flex-col overflow-hidden bg-panel text-text outline-none max-md:app-height max-md:w-full max-md:pb-[env(safe-area-inset-bottom)] md:max-h-[calc(100dvh-6.25rem)] md:w-170 md:rounded-2xl md:border md:border-line md:shadow-[0_24px_70px_#0009]"
                      )
                    )
                    .children(
                      dialog
                        .title(h.h2.class("sr-only"))
                        .children(text.searchNotes),
                      SearchPanel(h, {
                        key: `${turn}`,
                        onEmit: {
                          Closed: () => SearchViewMessage.Closed(),
                          Copied: () => SearchViewMessage.Copied(),
                          FailedCopy: ({ id }) =>
                            SearchViewMessage.FailedCopy({ id }),
                          Opened: ({ id }) => SearchViewMessage.Opened({ id }),
                        },
                        props: { readOnly: h.props.readOnly },
                      }),
                      h.span.attr("hidden", "").onMount(CoversPingo())
                    )
                )
            )
          ),
    });
  },
});
