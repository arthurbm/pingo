import { exports } from "cloudflare:workers";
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

interface Moment {
  /** In milliseconds since 1970, and about half a minute exact. */
  readonly at?: number;
  /** The exact point. */
  readonly bookmark?: string;
}

export class OwnerObject extends DeployedOwnerObject {
  /** Replaces everything in it by what it held then. `undo` leads back. */
  async restore({ at, bookmark }: Moment) {
    const { storage } = this.ctx;
    const to = bookmark ?? (await storage.getBookmarkForTime(at ?? 0));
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
  const asked = JSON.parse(body) as Moment & { now: number; owner: string };
  return Math.abs(Date.now() - asked.now) < PROOF_MILLIS ? asked : undefined;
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
