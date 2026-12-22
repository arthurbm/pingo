import { exports } from "cloudflare:workers";
import { CloudflareTracer } from "@effect/platform-cloudflare";
import { Unauthenticated } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { identify, SESSION_HEADER } from "./identity.ts";

export { OwnerObject } from "./owner-object.ts";

const encodeUnauthenticated = Schema.encodeSync(Unauthenticated);

/**
 * Identifies the owner and hands the request to their Durable Object, which
 * serves the whole HTTP and WebSocket contract next to its data.
 */
const handle = Effect.fn("Worker.handle")(
  function* (request: Request) {
    const { owner, session } = yield* identify(request);
    const forwarded = new Request(request);
    forwarded.headers.set(SESSION_HEADER, session);
    return yield* Effect.promise(() =>
      exports.OwnerObject.getByName(owner).fetch(forwarded)
    );
  },
  Effect.catchTag("Unauthenticated", (error) =>
    Effect.succeed(Response.json(encodeUnauthenticated(error), { status: 401 }))
  ),
  Effect.provide(CloudflareTracer.layer)
);

export default {
  fetch: (request): Promise<Response> => Effect.runPromise(handle(request)),
} satisfies ExportedHandler;
