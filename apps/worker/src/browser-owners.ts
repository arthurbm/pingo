import { env } from "cloudflare:workers";
import { Clock, Effect } from "effect";
import type { EndedBrowser } from "./browsers.ts";
import type { Session } from "./session.ts";
import { isRestricted } from "./session.ts";

/**
 * What D1 knows about browsers: which login each one uses, and whose object
 * answers one without a login. It only finds the way. What a browser may see is
 * decided in the owner's object, which asks nothing here.
 */

const DAY = 24 * 60 * 60 * 1000;
/** Longer than any grant, so that its browser can hear that it ended. */
const WORK_MILLIS = 120 * DAY;
/** The longest a browser keeps its cookie, and so what it has to erase. */
const PERSONAL_MILLIS = 400 * DAY;

const millisOf = (session: Session) =>
  isRestricted(session) ? WORK_MILLIS : PERSONAL_MILLIS;

/**
 * Leads a browser without a login to an owner. `since` is when it got or lost
 * its access there, and the last of these is what it hears about. Not if the account was deleted
 * meanwhile, because its object is empty and would take the browser for new.
 */
const lead = (session: Session, owner: string, since: number) =>
  env.IDENTITY.prepare(
    `INSERT INTO browser_owner (session, owner, forget_at)
      SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM user WHERE id = ?2)
      ON CONFLICT (session) DO UPDATE SET owner = excluded.owner,
        forget_at = excluded.forget_at, account_ended = 0
        WHERE excluded.forget_at >= forget_at`
  ).bind(session, owner, since + millisOf(session));

const deleteLogins = "DELETE FROM session WHERE userId = ?1 AND browser";

export interface BrowserOwner {
  /** The whole account is gone, and with it the owner's object. */
  readonly accountEnded: 0 | 1;
  readonly forgetAt: number;
  readonly owner: string;
  readonly session: Session;
}

/**
 * Whose a browser without a login is. One that was used in both ways is two
 * **Sessions**, and the one with the latest news answers.
 */
export const ownerOf = Effect.fn("ownerOf")(function* (
  sessions: readonly Session[]
) {
  const now = yield* Clock.currentTimeMillis;
  const { results } = yield* Effect.promise(() =>
    env.IDENTITY.prepare(
      `SELECT session, owner, forget_at AS forgetAt,
          account_ended AS accountEnded
        FROM browser_owner
        WHERE session IN (SELECT value FROM json_each(?1)) AND forget_at > ?2`
    )
      .bind(JSON.stringify(sessions), now)
      .all<BrowserOwner>()
  );
  const since = ({ forgetAt, session }: BrowserOwner) =>
    forgetAt - millisOf(session);
  return results.toSorted((a, b) => since(b) - since(a))[0];
});

/** Lets a work browser reach this owner. Returns the statement, to batch it. */
export const leadToOwner = Effect.fnUntraced(function* (
  session: Session,
  owner: string
) {
  return lead(session, owner, yield* Clock.currentTimeMillis);
});

/**
 * Ties a login to the first browser that uses it, so that ending the browser
 * can end the login. False if it already belongs to another browser.
 */
export const bindLogin = Effect.fn("bindLogin")(
  (loginId: string, browser: Session) =>
    Effect.promise(async () => {
      const [bound] = await env.IDENTITY.batch([
        env.IDENTITY.prepare(
          // Two first requests at once find it unused, and both are right.
          `UPDATE session SET browser = ?2
            WHERE id = ?1 AND (browser IS NULL OR browser = ?2)`
        ).bind(loginId, browser),
        // Another person may be using this browser now.
        env.IDENTITY.prepare(
          "DELETE FROM browser_owner WHERE session = ?1"
        ).bind(browser),
      ]);
      return bound?.meta.changes === 1;
    })
);

/**
 * Ends the logins of personal browsers whose access the owner ended. They can
 * still find the owner's object, only to hear about it and erase what they keep.
 * Repeating it changes nothing.
 */
export const endLogins = Effect.fn("endLogins")(function* (
  owner: string,
  browsers: readonly EndedBrowser[]
) {
  const personal = browsers.filter(({ id }) => !isRestricted(id));
  if (personal.length > 0) {
    yield* Effect.promise(() =>
      env.IDENTITY.batch(
        personal.flatMap(({ endedAt, id }) => [
          env.IDENTITY.prepare(`${deleteLogins} = ?2`).bind(owner, id),
          lead(id, owner, endedAt),
        ])
      )
    );
  }
});

/** Ends every other login of an owner, whatever browser has it. */
export const endOtherLogins = Effect.fn("endOtherLogins")(
  (owner: string, kept: Session) =>
    Effect.promise(() =>
      env.IDENTITY.prepare(`${deleteLogins} IS NOT ?2`).bind(owner, kept).run()
    )
);

/** Forgets a browser that signed out. */
export const forgetBrowser = Effect.fn("forgetBrowser")((session: Session) =>
  Effect.promise(() =>
    env.IDENTITY.batch([
      env.IDENTITY.prepare("DELETE FROM browser_owner WHERE session = ?1").bind(
        session
      ),
      env.IDENTITY.prepare("DELETE FROM work_request WHERE session = ?1").bind(
        session
      ),
    ])
  )
);

/**
 * Removes a person and everything about them, in one step. Each browser keeps a
 * sign that the account ended, so that it erases its own copy, unless somebody
 * else is signed in there by now. Repeating it changes nothing.
 */
export const forgetOwner = Effect.fn("forgetOwner")(function* (
  owner: string,
  /** The personal ones. The others already lead here. */
  browsers: readonly Session[]
) {
  const now = yield* Clock.currentTimeMillis;
  yield* Effect.promise(() =>
    env.IDENTITY.batch([
      env.IDENTITY.prepare(
        "UPDATE browser_owner SET account_ended = 1 WHERE owner = ?1"
      ).bind(owner),
      env.IDENTITY.prepare(
        `INSERT INTO browser_owner (session, owner, forget_at, account_ended)
          SELECT value, ?1, ?2, 1 FROM json_each(?3)
            WHERE EXISTS (SELECT 1 FROM user WHERE id = ?1)
              AND NOT EXISTS (SELECT 1 FROM session
                WHERE browser = value AND userId <> ?1 AND expiresAt > ?4
                  AND createdAt > (SELECT COALESCE(MAX(createdAt), '')
                    FROM session WHERE browser = value AND userId = ?1))
          ON CONFLICT (session) DO NOTHING`
      ).bind(
        owner,
        now + PERSONAL_MILLIS,
        JSON.stringify(browsers),
        new Date(now).toISOString()
      ),
      env.IDENTITY.prepare("DELETE FROM work_request WHERE owner = ?1").bind(
        owner
      ),
      // Whom the operator invited, from before anyone could sign in.
      env.IDENTITY.prepare(
        `DELETE FROM invitation WHERE subject IN
            (SELECT accountId FROM account WHERE userId = ?1)
          OR email = (SELECT email FROM user WHERE id = ?1)`
      ).bind(owner),
      env.IDENTITY.prepare("DELETE FROM session WHERE userId = ?1").bind(owner),
      env.IDENTITY.prepare("DELETE FROM account WHERE userId = ?1").bind(owner),
      env.IDENTITY.prepare("DELETE FROM user WHERE id = ?1").bind(owner),
    ])
  );
});
