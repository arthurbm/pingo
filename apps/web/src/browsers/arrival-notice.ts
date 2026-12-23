import { Arrival } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";
import { whyNot } from "#failure";
import { noticePill } from "#notice-pill";
import { Server } from "#server";
import { sheet, sheetAnswer } from "#sheet";
import { dayOf, text, timeOf } from "#text";
import { Toast, toast } from "#toast";
import { isEscape, WayBack } from "#way-back";
import { EndAccess, googleHint } from "./end-access.ts";
import { nameOf } from "./list-browsers.ts";
import { LiveArrivals } from "./live-arrivals.ts";

const ArrivalNoticeMessage = UiSchema.TaggedEnum({
  ChangedArrivals: { arrivals: Schema.Array(Arrival) },
  ClickedEnd: { id: Schema.String },
  ClickedMine: { until: Schema.Number },
  ClickedNotice: { arrival: Arrival },
  Ended: {},
  Failed: { problem: Schema.String },
  RequestedClose: {},
  Seen: {},
});

/** Stops telling this browser about whoever arrived until then. */
class SeeArrivals extends Command.Service<SeeArrivals>()(
  "browsers/SeeArrivals",
  { args: { until: Schema.Number }, success: ArrivalNoticeMessage }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      ({ api }) =>
        ({ until }) =>
          api.browsers.seeArrivals({ payload: { until } }).pipe(
            Effect.timeout("15 seconds"),
            Effect.match({
              onFailure: (error) =>
                ArrivalNoticeMessage.Failed({ problem: whyNot(error) }),
              onSuccess: () => ArrivalNoticeMessage.Seen(),
            })
          )
    )
  );
}

const whenOf = ({ arrivedAt }: Arrival) =>
  `${dayOf(arrivedAt)}, ${timeOf(arrivedAt)}`;

/**
 * Tells a personal browser, wherever the person is in the app, that another one
 * got in, and lets them end it. The app hosts it once.
 */
export const ArrivalNotice = Html.component({
  message: ArrivalNoticeMessage,
  model: Schema.Struct({
    /** The one in question. It stays while the sheet closes. */
    arrival: Schema.NullOr(Arrival),
    open: Schema.Boolean,
    /** Why the last try did not work. */
    problem: Schema.NullOr(Schema.String),
  }),
  name: "ArrivalNotice",
  queries: {
    arrivals: {
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result)
          ? ArrivalNoticeMessage.ChangedArrivals({ arrivals: result.value })
          : undefined,
      query: LiveArrivals,
    },
  },
})
  .make({
    init: () => ({ arrival: null, open: false, problem: null }),
    update: {
      ChangedArrivals: ($, { arrivals }) =>
        // Answered on another device, or its access is over.
        $.model.open && !arrivals.some(({ id }) => id === $.model.arrival?.id)
          ? $.evolve({ open: false })
          : $.model,
      ClickedEnd: ($, { id }) =>
        $.evolve({ problem: null }).run(
          EndAccess.make({ id }).pipe(
            Command.map((problem) =>
              problem === null
                ? ArrivalNoticeMessage.Ended()
                : ArrivalNoticeMessage.Failed({ problem })
            )
          )
        ),
      ClickedMine: ($, { until }) =>
        $.evolve({ problem: null }).run(SeeArrivals.make({ until })),
      ClickedNotice: (_, { arrival }) => ({
        arrival,
        open: true,
        problem: null,
      }),
      Ended: ($) =>
        $.evolve({ open: false }).send(
          Toast,
          toast.Said({ mood: "serious", words: text.accessEnded })
        ),
      Failed: ($, { problem }) => $.evolve({ problem }),
      RequestedClose: ($) => $.evolve({ open: false }),
      Seen: ($) => $.evolve({ open: false }),
    },
    view: (h, { arrival, open, problem }) => {
      // The oldest first, so that answering one leaves the others.
      const [next] = AsyncResult.getOrElse(h.queries.arrivals, () => []);
      const busy = h.isRunning(EndAccess) || h.isRunning(SeeArrivals);
      return h.div.class("flex-none md:relative md:h-0").children(
        h.div.attr("role", "status").children(
          next &&
            noticePill(h, {
              clicked: ArrivalNoticeMessage.ClickedNotice({ arrival: next }),
              details: text.arrivalFrom(nameOf(next.browser), whenOf(next)),
              icon: "phone",
              key: next.id,
              title: text.arrivalTitle,
            })
        ),
        Dialog(h, {
          onEmit: {
            RequestedClose: () => ArrivalNoticeMessage.RequestedClose(),
            RequestedOpen: () => undefined,
            Settled: () => undefined,
          },
          props: { finalFocus: false, open },
          view: (dialog) =>
            h.div
              .onMount(WayBack({ open }))
              .on("keydown", (event) =>
                isEscape(event)
                  ? ArrivalNoticeMessage.RequestedClose()
                  : undefined
              )
              .children(
                arrival &&
                  sheet(h, dialog, text.arrivalTitleAsk, [
                    // Not a button: someone may be typing when the sheet opens.
                    dialog
                      .initialFocus(h.div)
                      .attr("tabindex", "-1")
                      .class("outline-none")
                      .children(
                        dialog
                          .description(
                            h.p.class(
                              "mt-1.5 mb-3 text-pretty text-[0.9375rem] leading-5.5"
                            )
                          )
                          .children(
                            text.arrivalHint(
                              nameOf(arrival.browser),
                              whenOf(arrival)
                            )
                          ),
                        googleHint(h, text.arrivalNotMine)
                      ),
                    problem !== null &&
                      h.p
                        .attr("role", "alert")
                        .class("mb-3 text-[0.9375rem] text-notice leading-5.5")
                        .children(problem),
                    h.div.class("flex flex-wrap gap-2.5").children(
                      h.button
                        .attr("type", "button")
                        .disabled(busy)
                        .class(sheetAnswer.plain)
                        .on(
                          "click",
                          ArrivalNoticeMessage.ClickedEnd({ id: arrival.id })
                        )
                        .children(text.endAccess),
                      h.button
                        .attr("type", "button")
                        .disabled(busy)
                        .class(sheetAnswer.main)
                        .on(
                          "click",
                          ArrivalNoticeMessage.ClickedMine({
                            until: arrival.arrivedAt,
                          })
                        )
                        .children(text.arrivalMine)
                    ),
                  ])
              ),
        })
      );
    },
  })
  .pipe(
    Component.provide([EndAccess.layer, LiveArrivals.layer, SeeArrivals.layer])
  );
