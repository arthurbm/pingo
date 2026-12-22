import { AccessRequest } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { Icon } from "#icons";
import { Server } from "#server";
import { sheet, sheetAnswer } from "#sheet";
import { text, timeOf } from "#text";
import { Toast, toast } from "#toast";
import { BrowsersTag, nameOf } from "./list-browsers.ts";
import { LiveRequests } from "./live-requests.ts";

const RequestNoticeMessage = UiSchema.TaggedEnum({
  ChangedRequests: { requests: Schema.Array(AccessRequest) },
  ClickedDecide: { approve: Schema.Boolean, id: Schema.String },
  ClickedNotice: { request: AccessRequest },
  Decided: { approved: Schema.Boolean },
  /** Another browser decided first, or it expired. */
  DecidedElsewhere: {},
  FailedDecide: {},
  RequestedClose: {},
});

class Decide extends Command.Service<Decide>()("browsers/Decide", {
  args: { approve: Schema.Boolean, id: Schema.String },
  invalidates: () => [BrowsersTag],
  success: RequestNoticeMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(Server, ({ api }) => ({ approve, id }) => {
      const params = { id };
      const decision = approve
        ? api.browsers.approve({
            params,
            payload: { access: { _tag: "Personal" } },
          })
        : api.browsers.refuse({ params });
      return decision.pipe(
        Effect.timeout("15 seconds"),
        Effect.as(RequestNoticeMessage.Decided({ approved: approve })),
        Effect.catchTag("RequestGone", () =>
          Effect.succeed(RequestNoticeMessage.DecidedElsewhere())
        ),
        Effect.catch(() => Effect.succeed(RequestNoticeMessage.FailedDecide()))
      );
    })
  );
}

/**
 * Tells a trusted browser, wherever the person is in the app, that another one
 * wants in, and takes the decision. The app hosts it once.
 */
export const RequestNotice = Html.component({
  message: RequestNoticeMessage,
  model: Schema.Struct({
    deciding: Schema.Boolean,
    failed: Schema.Boolean,
    open: Schema.Boolean,
    /** The one being decided. It stays while the sheet closes. */
    request: Schema.NullOr(AccessRequest),
  }),
  name: "RequestNotice",
  queries: {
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
      deciding: false,
      failed: false,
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
              toast.Said({ words: text.requestGone })
            )
          : $.model,
      ClickedDecide: ($, { approve, id }) =>
        $.evolve({ deciding: true, failed: false }).run(
          Decide.make({ approve, id })
        ),
      ClickedNotice: (_, { request }) => ({
        deciding: false,
        failed: false,
        open: true,
        request,
      }),
      Decided: ($, { approved }) =>
        $.evolve({ deciding: false, open: false }).send(
          Toast,
          toast.Said({
            words: approved ? text.accessAllowed : text.accessRefused,
          })
        ),
      DecidedElsewhere: ($) =>
        $.evolve({ deciding: false, open: false }).send(
          Toast,
          toast.Said({ words: text.requestGone })
        ),
      FailedDecide: ($) => $.evolve({ deciding: false, failed: true }),
      RequestedClose: ($) => $.evolve({ open: false }),
    },
    view: (h, { deciding, failed, open, request }) => {
      const waiting = AsyncResult.match(h.queries.requests, {
        onFailure: () => [],
        onInitial: () => [],
        onSuccess: ({ value }) => value,
      });
      // The person is most likely adding the browser that asked last.
      const latest = waiting.at(-1);

      return h.div.class("flex-none md:relative md:h-0").children(
        h.div.attr("role", "status").children(
          latest &&
            h.button
              .key(latest.id)
              .attr("type", "button")
              .class(
                "flex items-center gap-3 rounded-2xl bg-control text-left text-fg starting:opacity-0 transition-opacity duration-200 ease-out motion-reduce:transition-none",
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
          props: { open },
          view: (dialog) =>
            h.div(
              request &&
                sheet(h, dialog, text.newBrowser, [
                  h.p
                    .class("mt-1 text-[0.9375rem] text-soft leading-5.5")
                    .children(
                      `${nameOf(request.browser)}, ${timeOf(request.requestedAt)}`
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
                  dialog
                    .description(
                      h.p.class(
                        "my-4 text-pretty text-[0.9375rem] text-notice leading-5.5"
                      )
                    )
                    .children(text.requestEffect),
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
                          approve: false,
                          id: request.id,
                        })
                      )
                      .children(text.refuse),
                    h.button
                      .attr("type", "button")
                      .disabled(deciding)
                      .class(sheetAnswer.main)
                      .on(
                        "click",
                        RequestNoticeMessage.ClickedDecide({
                          approve: true,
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
  .pipe(Component.provide([Decide.layer, LiveRequests.layer]));
