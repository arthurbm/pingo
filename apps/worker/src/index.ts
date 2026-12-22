import { exports } from "cloudflare:workers";
import { CloudflareTracer } from "@effect/platform-cloudflare";
import {
  OWNER_HEADER,
  OWNER_PARAMETER,
  Unauthenticated,
} from "@pingo/domain";
import { Effect, Schema } from "effect";
import { identify, SESSION_HEADER } from "./identity.ts";

export { OwnerObject } from "./owner-object.ts";

const encodeUnauthenticated = Schema.encodeSync(Unauthenticated);

/** The owner the sender believes is signed in, if it says so. */
const expectedOwner = (request: Request) =>
  request.headers.get(OWNER_HEADER) ??
  new URL(request.url).searchParams.get(OWNER_PARAMETER);

/**
 * Identifies the owner and hands the request to their Durable Object, which
 * serves the whole HTTP and WebSocket contract next to its data.
 */
const handle = Effect.fn("Worker.handle")(
  function* (request: Request) {
    const { owner, session } = yield* identify(request);
    if ((expectedOwner(request) ?? owner) !== owner) {
      return yield* new Unauthenticated();
    }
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
