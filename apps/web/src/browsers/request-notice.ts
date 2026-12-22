import type { Collection } from "@pingo/domain";
import { AccessChoice, AccessHours, AccessRequest } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { Icon } from "#icons";
import { destinationOf, namesOf } from "#notes/destination";
import { bookOf, LiveNotes } from "#notes/live-notes";
import type { NoteBook } from "#notes/note-sync";
import { Server } from "#server";
import { sheet, sheetAnswer } from "#sheet";
import { listOf, text, timeOf, untilOf } from "#text";
import { Toast, toast } from "#toast";
import { isEscape, WayBack } from "#way-back";
import { BrowsersTag, nameOf } from "./list-browsers.ts";
import { LiveRequests } from "./live-requests.ts";

const RequestNoticeMessage = UiSchema.TaggedEnum({
  ChangedRequests: { requests: Schema.Array(AccessRequest) },
  /** `null` refuses. */
  ClickedDecide: { access: Schema.NullOr(AccessChoice), id: Schema.String },
  ClickedHours: { hours: AccessHours },
  ClickedNotice: { request: AccessRequest },
  ClickedToggle: { collection: Schema.String },
  Decided: { approved: Schema.Boolean },
  /** Another browser decided first, or it expired. */
  DecidedElsewhere: {},
  FailedDecide: {},
  RequestedClose: {},
});

class Decide extends Command.Service<Decide>()("browsers/Decide", {
  args: { access: Schema.NullOr(AccessChoice), id: Schema.String },
  invalidates: () => [BrowsersTag],
  success: RequestNoticeMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(Server, ({ api }) => ({ access, id }) => {
      const params = { id };
      const decision = access
        ? api.browsers.approve({ params, payload: { access } })
        : api.browsers.refuse({ params });
      return decision.pipe(
        Effect.timeout("15 seconds"),
        Effect.as(RequestNoticeMessage.Decided({ approved: access !== null })),
        Effect.catchTag("RequestGone", () =>
          Effect.succeed(RequestNoticeMessage.DecidedElsewhere())
        ),
        Effect.catch(() => Effect.succeed(RequestNoticeMessage.FailedDecide()))
      );
    })
  );
}

const HOUR_MILLIS = 60 * 60 * 1000;
const MONTH = 720;
const DURATIONS: readonly AccessHours[] = [8, MONTH, 2160];

/** What allowing would give, or `null` while a choice is missing. */
const accessOf = (
  request: AccessRequest | null,
  [first, ...others]: readonly string[],
  hours: AccessHours
): AccessChoice | null => {
  if (!request?.restricted) {
    return { _tag: "Personal" };
  }
  return first === undefined
    ? null
    : { _tag: "Restricted", collections: [first, ...others], hours };
};

/** What a work browser would see from now on, in one sentence. */
const workEffect = (
  book: NoteBook | undefined,
  chosen: readonly string[],
  hours: AccessHours
) => {
  if (!book?.collections.length) {
    return text.createCollectionFirst;
  }
  if (chosen.length === 0) {
    return text.chooseCollection;
  }
  const visible = Array.from(book.notes.values()).filter(
    ({ collection, draft }) =>
      !draft && collection !== null && chosen.includes(collection)
  );
  return text.nowVisible(
    visible.length,
    listOf(namesOf(book.collections, chosen)),
    untilOf(Date.now() + hours * HOUR_MILLIS)
  );
};

/** Which **Collections** a work browser may see, and for how long. */
const workChoices = (
  h: Html.H<typeof RequestNoticeMessage.Type>,
  collections: readonly Collection[],
  chosen: readonly string[],
  hours: AccessHours
) =>
  collections.length > 0 && [
    h.h3
      .class("mt-4 mb-1 font-semibold text-fg text-sm")
      .children(text.whatItSees),
    h.div.class("-mx-2.5").children(
      collections.map(({ id }) => {
        const { color, icon, name } = destinationOf(collections, id);
        const on = chosen.includes(id);
        return h.button
          .key(id)
          .attrs({ "aria-pressed": on ? "true" : "false", type: "button" })
          .class(
            "flex min-h-12 w-full items-center gap-3.5 rounded-xl px-2.5 text-left font-semibold text-fg hover:bg-tint active:scale-100"
          )
          .on("click", RequestNoticeMessage.ClickedToggle({ collection: id }))
          .children(
            h.span.class(color).children(Icon(h, icon)),
            h.span.class("min-w-0 flex-1 truncate").children(name),
            h.span
              .class(
                "grid size-6 flex-none place-items-center rounded-md border-[1.5px] [&_svg]:size-4",
                on ? "border-accent bg-solid text-on" : "border-soft"
              )
              .children(on && Icon(h, "check"))
          );
      })
    ),
    h.h3
      .class("mt-3 mb-2 font-semibold text-fg text-sm")
      .children(text.howLong),
    h.div.class("flex gap-2").children(
      DURATIONS.map((duration) =>
        h.button
          .key(String(duration))
          .attrs({
            "aria-pressed": duration === hours ? "true" : "false",
            type: "button",
          })
          .class(
            "min-h-11 flex-1 rounded-xl px-2 font-semibold text-[0.9375rem] text-fg",
            duration === hours
              ? "bg-tint shadow-[inset_0_0_0_1.5px_var(--accent)]"
              : "bg-control"
          )
          .on("click", RequestNoticeMessage.ClickedHours({ hours: duration }))
          .children(text.accessHours[duration])
      )
    ),
  ];

/**
 * Tells a trusted browser, wherever the person is in the app, that another one
 * wants in, and takes the decision. The app hosts it once.
 */
export const RequestNotice = Html.component({
  message: RequestNoticeMessage,
  model: Schema.Struct({
    /** What a work browser would see. Nothing until the person says so. */
    chosen: Schema.Array(Schema.String),
    deciding: Schema.Boolean,
    failed: Schema.Boolean,
    hours: AccessHours,
    open: Schema.Boolean,
    /** The one being decided. It stays while the sheet closes. */
    request: Schema.NullOr(AccessRequest),
  }),
  name: "RequestNotice",
  queries: {
    book: { args: () => ({}), query: LiveNotes },
    requests: {
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result)
          ? RequestNoticeMessage.ChangedRequests({ requests: result.value })
          : undefined,
      query: LiveRequests,
    },
  },
})
  .make({
    init: () => ({
      chosen: [],
      deciding: false,
      failed: false,
      hours: MONTH,
      open: false,
      request: null,
    }),
    update: {
      ChangedRequests: ($, { requests }) =>
        // A decision made here says so by itself, and closes the sheet.
        $.model.open &&
        !$.model.deciding &&
        !requests.some(({ id }) => id === $.model.request?.id)
          ? $.evolve({ open: false }).send(
              Toast,
              toast.Said({ mood: "serious", words: text.requestGone })
            )
          : $.model,
      ClickedDecide: ($, { access, id }) =>
        $.evolve({ deciding: true, failed: false }).run(
          Decide.make({ access, id })
        ),
      ClickedHours: ($, { hours }) => $.evolve({ hours }),
      ClickedNotice: (_, { request }) => ({
        chosen: [],
        deciding: false,
        failed: false,
        hours: MONTH,
        open: true,
        request,
      }),
      ClickedToggle: ($, { collection }) =>
        $.evolve({
          chosen: (chosen) =>
            chosen.includes(collection)
              ? chosen.filter((id) => id !== collection)
              : [...chosen, collection],
        }),
      Decided: ($, { approved }) =>
        $.evolve({ deciding: false, open: false }).send(
          Toast,
          toast.Said({
            mood: approved ? "glad" : "serious",
            words: approved ? text.accessAllowed : text.accessRefused,
          })
        ),
      DecidedElsewhere: ($) =>
        $.evolve({ deciding: false, open: false }).send(
          Toast,
          toast.Said({ mood: "serious", words: text.requestGone })
        ),
      FailedDecide: ($) => $.evolve({ deciding: false, failed: true }),
      RequestedClose: ($) => $.evolve({ open: false }),
    },
    view: (h, { chosen, deciding, failed, hours, open, request }) => {
      const waiting = AsyncResult.match(h.queries.requests, {
        onFailure: () => [],
        onInitial: () => [],
        onSuccess: ({ value }) => value,
      });
      const book = bookOf(h.queries.book);
      const title = request?.restricted ? text.requestSome : text.requestAll;
      const access = accessOf(request, chosen, hours);
      // The person is most likely adding the browser that asked last.
      const latest = waiting.at(-1);

      return h.div.class("flex-none md:relative md:h-0").children(
        h.div.attr("role", "status").children(
          latest &&
            h.button
              .key(latest.id)
              .attr("type", "button")
              .class(
                "flex items-center gap-3 rounded-2xl bg-control text-left text-fg starting:opacity-0 transition duration-move ease-out active:scale-100 motion-safe:starting:-translate-y-2.5 motion-reduce:duration-swap",
                "max-md:mx-3.5 max-md:mt-2.5 max-md:w-[calc(100%-1.75rem)] max-md:p-3 max-md:pl-3.5",
                "md:-translate-x-1/2 md:absolute md:top-2.5 md:left-1/2 md:h-10 md:rounded-xl md:px-3.5"
              )
              // Leaves the cursor in the text, which gets it back afterwards.
              .on("pointerdown", () => undefined, { preventDefault: "always" })
              .on(
                "click",
                RequestNoticeMessage.ClickedNotice({ request: latest })
              )
              .children(
                Icon(h, "computer"),
                h.span
                  .class("min-w-0 md:flex md:items-baseline md:gap-2.5")
                  .children(
                    h.b
                      .class("block font-semibold leading-5.5")
                      .children(text.requestTitle),
                    h.span
                      .class("block text-sm text-soft leading-5 md:truncate")
                      .children(
                        text.requestFrom(nameOf(latest.browser), latest.number)
                      )
                  ),
                h.span
                  .class("ml-auto text-soft [&_svg]:size-4")
                  .children(Icon(h, "forward"))
              )
        ),
        Dialog(h, {
          onEmit: {
            RequestedClose: () => RequestNoticeMessage.RequestedClose(),
            RequestedOpen: () => undefined,
            Settled: () => undefined,
          },
          props: { finalFocus: false, open },
          view: (dialog) =>
            h.div
              .onMount(WayBack({ open }))
              .on("keydown", (event) =>
                isEscape(event)
                  ? RequestNoticeMessage.RequestedClose()
                  : undefined
              )
              .children(
                request &&
                  sheet(h, dialog, title, [
                    h.p
                      .class("mt-1 text-[0.9375rem] text-soft leading-5.5")
                      .children(
                        text.newBrowser(
                          nameOf(request.browser),
                          timeOf(request.requestedAt)
                        )
                      ),
                    // Not a button: someone may be typing when the sheet opens.
                    dialog
                      .initialFocus(h.div)
                      .attr("tabindex", "-1")
                      .class(
                        "mt-3 flex items-center justify-between gap-4 rounded-xl bg-bg px-3.5 py-2.5 outline-none"
                      )
                      .children(
                        h.span
                          .class("max-w-48 text-sm text-soft leading-5")
                          .children(text.requestNumber),
                        h.b
                          .class(
                            "font-bold text-3xl text-fg tabular-nums tracking-wider"
                          )
                          .children(request.number)
                      ),
                    request?.restricted &&
                      workChoices(h, book?.collections ?? [], chosen, hours),
                    dialog
                      .description(
                        h.p.class(
                          "my-4 text-pretty text-[0.9375rem] text-notice leading-5.5"
                        )
                      )
                      .children(
                        request.restricted
                          ? workEffect(book, chosen, hours)
                          : text.requestEffect
                      ),
                    failed &&
                      h.p
                        .attr("role", "alert")
                        .class("mb-3 text-[0.9375rem] text-notice leading-5.5")
                        .children(text.failed),
                    h.div.class("flex gap-2.5").children(
                      h.button
                        .attr("type", "button")
                        .disabled(deciding)
                        .class(sheetAnswer.plain)
                        .on(
                          "click",
                          RequestNoticeMessage.ClickedDecide({
                            access: null,
                            id: request.id,
                          })
                        )
                        .children(text.refuse),
                      h.button
                        .attr("type", "button")
                        .disabled(deciding || access === null)
                        .class(sheetAnswer.main)
                        .on(
                          "click",
                          RequestNoticeMessage.ClickedDecide({
                            access,
                            id: request.id,
                          })
                        )
                        .children(text.allow)
                    ),
                    dialog
                      .close(
                        h.button.class(
                          "mt-1.5 min-h-11 w-full text-[0.9375rem] text-soft underline-offset-4 hover:underline"
                        )
                      )
                      .children(text.decideLater),
                  ])
              ),
        })
      );
    },
  })
  .pipe(Component.provide([Decide.layer, LiveNotes.layer, LiveRequests.layer]));
