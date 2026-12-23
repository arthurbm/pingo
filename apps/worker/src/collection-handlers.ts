import { PingoApi } from "@pingo/domain";
import { Context, Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import type { Access } from "./access.ts";
import { CollectionRemoval } from "./collection-removal.ts";
import { Collections } from "./collections.ts";
import { personalAccess } from "./current-session.ts";
import { announceCollections } from "./deadlines.ts";
import { LiveSockets } from "./live-sockets.ts";

/** What the owner does with **Collections**, and who hears of it. */
export const CollectionHandlers = HttpApiBuilder.group(
  PingoApi,
  "collections",
  Effect.fn(function* (handlers) {
    const services = yield* Effect.context<
      Access | CollectionRemoval | Collections | LiveSockets
    >();
    const collections = Context.get(services, Collections);
    const live = Context.get(services, LiveSockets);
    const removals = Context.get(services, CollectionRemoval);
    return handlers.handleAll({
      change: Effect.fn(
        function* ({ params: { id }, payload }) {
          yield* personalAccess;
          if (yield* collections.change(id, payload)) {
            yield* announceCollections((seen) =>
              seen.some((collection) => collection.id === id)
            );
          }
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provide(services)
      ),
      create: Effect.fn(
        function* ({ params, payload }) {
          yield* personalAccess;
          if (yield* collections.create(params.id, payload)) {
            yield* announceCollections();
          }
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provide(services)
      ),
      remove: Effect.fn(
        function* ({ params: { id } }) {
          yield* personalAccess;
          const removal = yield* removals.remove(id);
          if (!removal) {
            return;
          }
          const { ended, narrowed } = removal;
          yield* live.close(ended);
          for (const note of new Set([...narrowed.values()].flat())) {
            yield* live.broadcast((_, session) =>
              narrowed.get(session)?.includes(note)
                ? { _tag: "NoteRemoved", id: note }
                : undefined
            );
          }
          yield* announceCollections((_, session) => narrowed.has(session), id);
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provide(services)
      ),
    });
  })
);
