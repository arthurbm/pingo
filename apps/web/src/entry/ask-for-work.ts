import { WorkApi } from "@pingo/domain";
import { Effect, Layer, Schedule } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command, Mount } from "effect/ui";
import { reopen } from "./ask-server.ts";
import { EntryMessage } from "./entry-message.ts";

/** How soon a work computer notices what the phone decided. */
const POLL = "2 seconds";

const http = FetchHttpClient.layer.pipe(
  Layer.provide(
    Layer.succeed(FetchHttpClient.RequestInit, { cache: "no-store" })
  )
);
const work = Effect.map(
  HttpApiClient.make(WorkApi, { baseUrl: location.origin }),
  (client) => client.work
);

/** Asks for access. A request that already waits stays, as after a reload. */
export const AskForWork = Command.make("AskForWork", {}, () =>
  Effect.flatMap(work, ({ ask }) => ask()).pipe(
    Effect.timeout("15 seconds"),
    Effect.map((status) => EntryMessage.Heard({ status })),
    Effect.catchTag("TooManyAttempts", ({ seconds }) =>
      Effect.succeed(EntryMessage.Failed({ seconds }))
    ),
    Effect.catch(() => Effect.succeed(EntryMessage.Failed({ seconds: null }))),
    Effect.provide(http)
  )
);

/**
 * Follows the request on screen until somebody decides or it expires. A lost
 * connection says nothing about it, so it goes on asking.
 */
export const AwaitAnswer = Mount.make(
  "AwaitAnswer",
  {},
  Effect.fn("AwaitAnswer")(function* () {
    const { current } = yield* work;
    const status = yield* current().pipe(
      Effect.timeout("10 seconds"),
      Effect.filterOrFail(({ _tag }) => _tag !== "Waiting"),
      Effect.retry(Schedule.spaced(POLL)),
      Effect.orDie
    );
    return status._tag === "Approved"
      ? yield* reopen
      : EntryMessage.Heard({ status });
  }, Effect.provide(http))
);
