import { Effect, Layer, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Button } from "effect/ui/kit";
import { Server } from "#server";
import { text } from "#text";
import { LivePings } from "./live-pings.ts";

const PingCounterMessage = UiSchema.TaggedEnum({
  ClickedSendPing: {},
  FailedRecordPing: {},
  SucceededRecordPing: {},
});

class RecordPing extends Command.Service<RecordPing>()("pings/RecordPing", {
  success: PingCounterMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      ({ api }) =>
        () =>
          api.pings.record().pipe(
            Effect.match({
              onFailure: () => PingCounterMessage.FailedRecordPing(),
              onSuccess: () => PingCounterMessage.SucceededRecordPing(),
            })
          )
    )
  );
}

/**
 * Proves the whole path: a click goes through the typed contract into the
 * owner's Durable Object and comes back live. Notes replace it.
 */
export const PingCounter = Html.component({
  message: PingCounterMessage,
  model: Schema.Struct({ failed: Schema.Boolean }),
  name: "PingCounter",
  queries: { pings: { args: () => ({}), query: LivePings } },
})
  .make({
    init: () => ({ failed: false }),
    update: {
      ClickedSendPing: ($) =>
        $.evolve({ failed: false }).run(RecordPing.make()),
      FailedRecordPing: ($) => $.evolve({ failed: true }),
      SucceededRecordPing: ($) => $.model,
    },
    view: (h, model) =>
      h.section.class("grid justify-items-start gap-4").children(
        h.p
          .attr("role", "status")
          .class("text-fg text-lg")
          .children(
            AsyncResult.match(h.queries.pings, {
              onFailure: () => text.connecting,
              onInitial: () => text.connecting,
              onSuccess: ({ value, waiting }) =>
                waiting ? text.reconnecting : text.pings(value.count),
            })
          ),
        Button(h, {
          onPress: PingCounterMessage.ClickedSendPing(),
          props: {
            disabled: h.isRunning(RecordPing),
            focusableWhenDisabled: true,
          },
        })
          .class("min-h-11 rounded-xl bg-solid px-4 font-semibold text-on")
          .children(text.sendPing),
        model.failed &&
          h.p
            .attr("role", "alert")
            .class("text-notice")
            .children(text.pingFailed)
      ),
  })
  .pipe(Component.provide(Layer.mergeAll(RecordPing.layer, LivePings.layer)));
