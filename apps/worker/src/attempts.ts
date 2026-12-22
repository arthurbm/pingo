import { env } from "cloudflare:workers";
import { TooManyAttempts } from "@pingo/domain";
import { Clock, Effect } from "effect";
import { keyedHash } from "./keyed-hash.ts";

/**
 * Counts one more try in this window, in one step, and refuses one too many,
 * which hears how long the window still lasts. A refused one is not counted, so
 * that repeating it writes nothing.
 */
export const countAttempt = Effect.fn("countAttempt")(function* (
  kind: string,
  who: string,
  limit: { readonly most: number; readonly millis: number }
) {
  const now = yield* Clock.currentTimeMillis;
  const key = yield* Effect.promise(() => keyedHash(kind, who));
  const [, counted, window] = yield* Effect.promise(() =>
    env.IDENTITY.batch<{ until: number }>([
      env.IDENTITY.prepare("DELETE FROM attempt WHERE until <= ?1").bind(now),
      env.IDENTITY.prepare(
        `INSERT INTO attempt (key, count, until) VALUES (?1, 1, ?2)
          ON CONFLICT (key) DO UPDATE SET count = count + 1
            WHERE count < ?3 RETURNING count`
      ).bind(key, now + limit.millis, limit.most),
      env.IDENTITY.prepare("SELECT until FROM attempt WHERE key = ?1").bind(
        key
      ),
    ])
  );
  if (counted?.results.length === 0) {
    const until = window?.results[0]?.until ?? now + limit.millis;
    return yield* new TooManyAttempts({
      seconds: Math.ceil((until - now) / 1000),
    });
  }
});
