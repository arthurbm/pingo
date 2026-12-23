import { PingoApi, Unapproved } from "@pingo/domain";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { Access } from "./access.ts";
import { Collections } from "./collections.ts";
import { currentAccess } from "./current-session.ts";
import { Notes } from "./notes.ts";

/** Hands an owner everything that is theirs, on a personal browser only. */
export const ExportHandlers = HttpApiBuilder.group(
  PingoApi,
  "export",
  Effect.fn(function* (handlers) {
    const access = yield* Access;
    const collections = yield* Collections;
    const notes = yield* Notes;
    return handlers.handleAll({
      all: Effect.fn(
        function* ({ query }) {
          const reader = yield* currentAccess;
          if (!reader.personal) {
            return yield* new Unapproved();
          }
          const list = yield* notes.list(reader);
          return {
            collections: (yield* collections.seenBy)(reader),
            labels: list.labels ?? [],
            notes: [...list.notes, ...list.archive],
            pins: list.pins.notes,
            trash: query.trash ? (list.trash ?? []) : [],
          };
        },
        Effect.catchTag("SqlError", Effect.die),
        Effect.provideService(Access, access)
      ),
    });
  })
);
