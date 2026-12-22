import type { ApprovedBrowser, Collection } from "@pingo/domain";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";
import { LIMIT_SECONDS } from "#failure";
import { Icon } from "#icons";
import { namesOf } from "#notes/destination";
import { LiveNotes } from "#notes/live-notes";
import { AppRoute } from "#routes";
import { sheet, sheetAnswer } from "#sheet";
import { dayOf, listOf, text, timeOf, untilOf, waitOf } from "#text";
import { Toast, toast } from "#toast";
import { EndAccess, googleHint } from "./end-access.ts";
import { ListBrowsers, nameOf } from "./list-browsers.ts";

/** Whose access is about to end. */
const Ending = UiSchema.TaggedEnum({
  One: {
    /** What tells it apart from another browser of the same name. */
    details: Schema.String,
    id: Schema.String,
    name: Schema.String,
    personal: Schema.Boolean,
  },
  Others: {},
});

const BrowserListMessage = UiSchema.TaggedEnum({
  AskedEnd: { ending: Ending },
  ClickedEnd: {},
  Ended: {},
  FailedEnd: { problem: Schema.String },
  RequestedClose: {},
});

/** What the access lets a browser see, in words. */
const accessWords = (
  access: ApprovedBrowser["access"],
  collections: readonly Collection[]
) =>
  access._tag === "Personal"
    ? text.fullAccess
    : text.seesOnly(
        listOf(namesOf(collections, access.collections)),
        untilOf(access.expiresAt)
      );

const lastUse = ({ connected, lastUsedAt }: ApprovedBrowser) =>
  connected
    ? text.connectedNow
    : text.lastUsed(dayOf(lastUsedAt), timeOf(lastUsedAt));

const row = <M>(
  h: Html.H<M>,
  approved: ApprovedBrowser,
  collections: readonly Collection[],
  end: (ending: typeof Ending.Type) => M
) => {
  const { access, browser, current, id } = approved;
  const name = nameOf(browser);
  const personal = access._tag === "Personal";
  const sees = accessWords(access, collections);
  const used = lastUse(approved);
  return h.li
    .key(id)
    .class(
      "flex items-start gap-3.5 border-line border-t py-3.5 text-soft first:border-t-0"
    )
    .children(
      h.span.class("mt-0.5").children(Icon(h, current ? "lock" : "computer")),
      h.div
        .class("min-w-0 flex-1 text-sm leading-5")
        .children(
          h.b
            .class("block font-semibold text-base text-fg leading-5.5")
            .children(current ? text.thisBrowser : name),
          current && h.span.class("block").children(name),
          h.span.class("block").children(sees),
          !current && h.span.class("block").children(used)
        ),
      !current &&
        h.button
          .attrs({
            "aria-label": text.endAccessOf(`${name}. ${sees}`),
            type: "button",
          })
          .class(
            "min-h-11 flex-none rounded-xl bg-control px-4 font-semibold text-[0.9375rem] text-fg"
          )
          .on(
            "click",
            end(
              Ending.One({
                // The title says already that it sees everything.
                details: personal ? `${used}.` : `${sees}. ${used}.`,
                id,
                name,
                personal,
              })
            )
          )
          .children(text.endAccess)
    );
};

/** Every browser with access to the notes, and how to end it. */
export const BrowserList = Html.component({
  message: BrowserListMessage,
  model: Schema.Struct({
    /** It stays while the sheet closes. */
    ending: Schema.NullOr(Ending),
    open: Schema.Boolean,
    /** Why the last try did not work. */
    problem: Schema.NullOr(Schema.String),
  }),
  name: "BrowserList",
  /** Where its close button says it leads. */
  props: Schema.Struct({ close: Schema.String }),
  queries: {
    book: { args: () => ({}), query: LiveNotes },
    browsers: { args: () => ({}), query: ListBrowsers },
  },
})
  .make({
    init: () => ({ ending: null, open: false, problem: null }),
    update: {
      AskedEnd: (_, { ending }) => ({ ending, open: true, problem: null }),
      ClickedEnd: ($) =>
        $.model.ending
          ? $.evolve({ problem: null }).run(
              EndAccess.make({
                id: $.model.ending._tag === "One" ? $.model.ending.id : null,
              }).pipe(
                Command.map((problem) =>
                  problem === null
                    ? BrowserListMessage.Ended()
                    : BrowserListMessage.FailedEnd({ problem })
                )
              )
            )
          : $.model,
      Ended: ($) =>
        $.evolve({ open: false }).send(
          Toast,
          toast.Said({ mood: "serious", words: text.accessEnded })
        ),
      FailedEnd: ($, { problem }) => $.evolve({ problem }),
      RequestedClose: ($) => $.evolve({ open: false }),
    },
    view: (h, { ending, open, problem }) => {
      const collections = AsyncResult.match(h.queries.book, {
        onFailure: () => [],
        onInitial: () => [],
        onSuccess: ({ value }) => value.collections,
      });
      const failed = (error: "Failed" | "Limited") =>
        h.p
          .attr("role", "alert")
          .class("text-pretty py-3 text-notice")
          .children(
            error === "Limited"
              ? text.limited(waitOf(LIMIT_SECONDS))
              : text.browsersFailed
          );
      const end = (what: typeof Ending.Type) =>
        BrowserListMessage.AskedEnd({ ending: what });
      return h.section
        .attr("aria-labelledby", h.id("title"))
        .class("flex min-h-0 flex-1 flex-col")
        .children(
          h.header
            .class(
              "flex h-15 flex-none items-center pr-2.5 pl-5.5 md:mt-2 md:pr-4 md:pl-14"
            )
            .children(
              h.h2
                .id(h.id("title"))
                .class("font-bold text-fg text-xl")
                .children(text.browsers),
              h.a
                .attrs({
                  "aria-label": h.props.close,
                  href: AppRoute.Capture.href(),
                })
                .class(
                  "press ml-auto grid size-11.5 place-items-center rounded-xl text-text"
                )
                .children(Icon(h, "close"))
            ),
          h.div
            .class(
              "min-h-0 flex-1 overflow-y-auto px-5.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:px-14"
            )
            .children(
              h.div.class("max-w-160").children(
                AsyncResult.matchWithError(h.queries.browsers, {
                  onDefect: () => failed("Failed"),
                  onError: failed,
                  onInitial: () =>
                    h.p
                      .attr("role", "status")
                      .class("py-3 text-soft")
                      .children(text.connecting),
                  onSuccess: ({ value }) => {
                    const mine = value.filter(({ current }) => current);
                    const others = value.filter(({ current }) => !current);
                    return [
                      h.ul(
                        [...mine, ...others].map((approved) =>
                          row(h, approved, collections, end)
                        )
                      ),
                      others.length > 1 &&
                        h.button
                          .attr("type", "button")
                          .class(
                            "mt-3 min-h-12 rounded-xl bg-control px-4 font-semibold text-fg max-md:w-full md:mr-3"
                          )
                          .on("click", end(Ending.Others()))
                          .children(text.endOthers),
                      h.a
                        .attr("href", AppRoute.Allow.href())
                        .class(
                          "press mt-3 flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-control px-4 font-semibold text-fg md:inline-flex"
                        )
                        .children(Icon(h, "computer"), text.allowWork),
                      others.length === 0 &&
                        h.p
                          .class("mt-4 text-pretty text-[0.9375rem] text-soft")
                          .children(text.addBrowserHint),
                    ];
                  },
                })
              )
            ),
          AlertDialog(h, {
            onEmit: {
              RequestedClose: () => BrowserListMessage.RequestedClose(),
              RequestedOpen: () => undefined,
              Settled: () => undefined,
            },
            props: { open },
            view: (dialog) =>
              h.div(
                ending &&
                  sheet(
                    h,
                    dialog,
                    ending._tag === "One"
                      ? text.endOneTitle(ending.name, ending.personal)
                      : text.endOthersTitle,
                    [
                      dialog
                        .description(
                          h.p.class(
                            "mt-1.5 mb-4 text-pretty text-[0.9375rem] leading-5.5"
                          )
                        )
                        .children(
                          ending._tag === "One" && [
                            h.span
                              .class("mb-1.5 block text-fg")
                              .children(ending.details),
                            text.endOneHint,
                          ],
                          ending._tag === "Others" && text.endOthersHint
                        ),
                      (ending._tag === "Others" || ending.personal) &&
                        googleHint(h, text.lostDevice),
                      problem !== null &&
                        h.p
                          .attr("role", "alert")
                          .class(
                            "mb-3 text-[0.9375rem] text-notice leading-5.5"
                          )
                          .children(problem),
                      h.div
                        .class("flex gap-2.5")
                        .children(
                          dialog
                            .close(
                              dialog.initialFocus(
                                h.button.class(sheetAnswer.plain)
                              )
                            )
                            .children(text.cancel),
                          h.button
                            .attr("type", "button")
                            .disabled(h.isRunning(EndAccess))
                            .class(sheetAnswer.main)
                            .on("click", BrowserListMessage.ClickedEnd())
                            .children(text.endAccess)
                        ),
                    ]
                  )
              ),
          })
        );
    },
  })
  .pipe(
    Component.provide([EndAccess.layer, ListBrowsers.layer, LiveNotes.layer])
  );
