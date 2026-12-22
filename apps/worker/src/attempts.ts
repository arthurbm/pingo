import { env } from "cloudflare:workers";
import { TooManyAttempts } from "@pingo/domain";
import { Clock, Effect } from "effect";
import { keyedHash } from "./keyed-hash.ts";

/** Counts one more try in this window, in one step, and refuses one too many. */
export const countAttempt = Effect.fn("countAttempt")(function* (
  kind: string,
  who: string,
  limit: { readonly most: number; readonly millis: number }
) {
  const now = yield* Clock.currentTimeMillis;
  const [, counted] = yield* Effect.promise(async () =>
    env.IDENTITY.batch<{ count: number }>([
      env.IDENTITY.prepare("DELETE FROM attempt WHERE until <= ?1").bind(now),
      env.IDENTITY.prepare(
        `INSERT INTO attempt (key, count, until) VALUES (?1, 1, ?2)
          ON CONFLICT (key) DO UPDATE SET count = count + 1 RETURNING count`
      ).bind(await keyedHash(kind, who), now + limit.millis),
    ])
  );
  if ((counted?.results[0]?.count ?? limit.most) > limit.most) {
    return yield* new TooManyAttempts();
  }
});
