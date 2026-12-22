import { PingoApi, Unapproved } from "@pingo/domain";
import { Context, Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import type { Access } from "./access.ts";
import { announceLabels } from "./announce.ts";
import type { Collections } from "./collections.ts";
import { currentAccess } from "./current-session.ts";
import type { LiveSockets } from "./live-sockets.ts";
import { Notes } from "./notes.ts";

/** Before anything looks at the names, so that nobody can ask with a guess. */
const requirePersonal = Effect.gen(function* () {
  const { personal } = yield* currentAccess;
  if (!personal) {
    return yield* new Unapproved();
  }
});

/** What the owner does with **Labels** as such, and who hears of it. */
export const LabelHandlers = HttpApiBuilder.group(
  PingoApi,
  "labels",
  Effect.fn(function* (handlers) {
    const services = yield* Effect.context<
      Access | Collections | LiveSockets | Notes
    >();
    const notes = Context.get(services, Notes);
    return handlers.handleAll({
      remove: Effect.fn(
        function* ({ payload: { name } }) {
          yield* requirePersonal;
          const change = yield* notes.removeLabel(name);
          if (change) {
            yield* announceLabels(change);
          }
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provide(services)
      ),
      rename: Effect.fn(
        function* ({ payload }) {
          yield* requirePersonal;
          const change = yield* notes.renameLabel(payload);
          if (change) {
            yield* announceLabels(change);
          }
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provide(services)
      ),
    });
  })
);
