import { exports } from "cloudflare:workers";
import { Option, Schema } from "effect";
import { knownBrowser } from "../identity.ts";
import { keyedHash } from "../keyed-hash.ts";
import { OwnerObject as DeployedOwnerObject } from "../owner-object.ts";
import { makeWorker } from "../worker.ts";

/**
 * MAINTENANCE ONLY. The Worker as always, plus one route that takes the object
 * of one owner back in time, which only the object itself can do. The operator
 * deploys it for as long as a restore takes, with `--with-restore`. No other
 * build may contain it. See docs/backup.md.
 */
const PATH = "/api/maintenance/restore";
/** How long the proof of a request is good. */
const PROOF_MILLIS = 5 * 60 * 1000;

const proven = { now: Schema.Finite, owner: Schema.NonEmptyString };
/** What it takes, and nothing that only looks like it. */
const Asked = Schema.fromJsonString(
  Schema.Union([
    /** The exact point. */
    Schema.Struct({ ...proven, bookmark: Schema.NonEmptyString }),
    /** In milliseconds since 1970, and about half a minute exact. */
    Schema.Struct({ ...proven, at: Schema.Finite }),
  ])
);
const decode = Schema.decodeUnknownOption(Asked);

export class OwnerObject extends DeployedOwnerObject {
  /** Replaces everything in it by what it held then. `undo` leads back. */
  async restore(moment: typeof Asked.Type) {
    const { storage } = this.ctx;
    const to =
      "bookmark" in moment
        ? moment.bookmark
        : await storage.getBookmarkForTime(moment.at);
    const undo = await storage.onNextSessionRestoreBookmark(to);
    // The next request starts it again, at that point.
    this.ctx.waitUntil(
      scheduler.wait(1000).then(() => this.ctx.abort("restoring"))
    );
    return { bookmark: to, undo };
  }
}

const worker = makeWorker(knownBrowser);

/** Whoever asks proves that they hold the secret of the deployment. */
const wanted = async (request: Request) => {
  const body = await request.text();
  const proof = request.headers.get("x-pingo-maintenance");
  if (proof !== (await keyedHash("maintenance", body))) {
    return;
  }
  const moment = Option.getOrUndefined(decode(body));
  return moment && Math.abs(Date.now() - moment.now) < PROOF_MILLIS
    ? moment
    : undefined;
};

export default {
  fetch: async (request) => {
    if (new URL(request.url).pathname !== PATH) {
      return worker.fetch(request);
    }
    const asked = await wanted(request);
    if (!asked) {
      return new Response("Not found", { status: 404 });
    }
    const object = exports.OwnerObject.getByName(
      asked.owner
    ) as unknown as DurableObjectStub<OwnerObject>;
    return Response.json(await object.restore(asked));
  },
} satisfies ExportedHandler;
