import { env } from "cloudflare:workers";
import { Clock, Effect } from "effect";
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

/** Leads a browser without a login to an owner. */
const lead = (session: Session, owner: string, now: number) =>
  env.IDENTITY.prepare(
    `INSERT OR REPLACE INTO browser_owner (session, owner, forget_at)
      VALUES (?1, ?2, ?3)`
  ).bind(
    session,
    owner,
    now + (isRestricted(session) ? WORK_MILLIS : PERSONAL_MILLIS)
  );

const deleteLogins = "DELETE FROM session WHERE userId = ?1 AND browser";

export interface BrowserOwner {
  readonly forgetAt: number;
  readonly owner: string;
}

/** The owner that a browser without a login belongs to. */
export const ownerOf = Effect.fn("ownerOf")(function* (session: Session) {
  const now = yield* Clock.currentTimeMillis;
  return yield* Effect.promise(() =>
    env.IDENTITY.prepare(
      `SELECT owner, forget_at AS forgetAt FROM browser_owner
        WHERE session = ?1 AND forget_at > ?2`
    )
      .bind(session, now)
      .first<BrowserOwner>()
  );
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
 */
export const endLogins = Effect.fn("endLogins")(function* (
  owner: string,
  browsers: readonly Session[]
) {
  const now = yield* Clock.currentTimeMillis;
  const personal = browsers.filter((browser) => !isRestricted(browser));
  if (personal.length > 0) {
    yield* Effect.promise(() =>
      env.IDENTITY.batch(
        personal.flatMap((browser) => [
          env.IDENTITY.prepare(`${deleteLogins} = ?2`).bind(owner, browser),
          lead(browser, owner, now),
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
