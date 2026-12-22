import { TooManyAttempts, WorkRequestStatus } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { describeBrowser } from "./browser-description.ts";
import { credentialFor, credentialOf } from "./credential.ts";
import { workSession } from "./session.ts";
import { askForWork, workRequestOf } from "./work-requests.ts";

/** See `WorkApi`. The Worker answers it, because no owner is known yet. */
export const WORK_PATH = "/api/work/request";

const encodeStatus = Schema.encodeSync(WorkRequestStatus);
const encodeTooMany = Schema.encodeSync(TooManyAttempts);

const answer = (status: WorkRequestStatus, cookie?: string) =>
  Response.json(encodeStatus(status), {
    headers: cookie ? { "set-cookie": cookie } : {},
  });

const ask = Effect.fn("work.ask")(
  function* (request: Request) {
    const { cookie, hash } = yield* credentialFor(request);
    const status = yield* askForWork(
      workSession(hash),
      describeBrowser(request.headers.get("user-agent") ?? ""),
      request.headers.get("cf-connecting-ip") ?? ""
    );
    return answer(status, cookie);
  },
  Effect.catchTag("TooManyAttempts", (error) =>
    Effect.succeed(Response.json(encodeTooMany(error), { status: 429 }))
  )
);

const current = Effect.fn("work.current")(function* (request: Request) {
  const credential = yield* credentialOf(request);
  return answer(
    credential
      ? yield* workRequestOf(workSession(credential.hash))
      : { _tag: "None" }
  );
});

export const serveWork = (request: Request) => {
  if (request.method === "POST") {
    return ask(request);
  }
  return request.method === "GET"
    ? current(request)
    : Effect.succeed(new Response("Not found", { status: 404 }));
};
