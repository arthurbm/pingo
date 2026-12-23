import { env } from "cloudflare:workers";
import type { BrowserDescription, WorkRequestStatus } from "@pingo/domain";
import { RequestGone, WorkRequest } from "@pingo/domain";
import { Clock, Effect, Schema } from "effect";
import { countAttempt } from "./attempts.ts";
import { leadToOwner } from "./browser-owners.ts";
import { Session } from "./session.ts";

/**
 * What work computers ask for. A request belongs to nobody until somebody
 * answers it, so it is in D1 and not in an owner's object.
 *
 * Its ID and code say which request it is and give nothing. The access goes to
 * the **Session** in the row, whose credential only the browser that asked has.
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const REQUEST_MILLIS = 10 * MINUTE;
/** How long an old one stays, to tell its browser what became of it. */
const MEMORY_MILLIS = 24 * HOUR;

const Row = Schema.Struct({
  approvedAt: Schema.NullOr(Schema.Number),
  code: Schema.String,
  expiresAt: Schema.Number,
  id: Schema.String,
  name: Schema.NullOr(Schema.String),
  number: Schema.String,
  refusedAt: Schema.NullOr(Schema.Number),
  session: Session,
  system: Schema.NullOr(Schema.String),
});
type Row = typeof Row.Type;
const decodeRow = Schema.decodeUnknownSync(Schema.NullOr(Row));
const COLUMNS = `session, id, code, number, name, system,
  expires_at AS expiresAt, approved_at AS approvedAt, refused_at AS refusedAt`;
/** Still undecided. ?1 is now, and ?2 the owner who would decide. */
const OPEN = `approved_at IS NULL AND refused_at IS NULL AND expires_at > ?1
  AND (owner IS NULL OR owner = ?2)`;

const first = (sql: string, ...values: readonly (number | string)[]) =>
  Effect.promise(async () =>
    decodeRow(
      await env.IDENTITY.prepare(sql)
        .bind(...values)
        .first()
    )
  );

const digits = (count: number) => {
  const [random = 0] = crypto.getRandomValues(new Uint32Array(1));
  return String(random % 10 ** count).padStart(count, "0");
};
const newId = () =>
  crypto
    .getRandomValues(new Uint8Array(16))
    .toBase64({ alphabet: "base64url", omitPadding: true });

const statusOf = (row: Row | null, now: number): WorkRequestStatus => {
  if (!row) {
    return { _tag: "None" };
  }
  if (row.approvedAt !== null) {
    return { _tag: "Approved" };
  }
  if (row.refusedAt !== null) {
    return { _tag: "Refused" };
  }
  const { code, expiresAt, id, number } = row;
  return expiresAt > now
    ? { _tag: "Waiting", code, expiresAt, id, number }
    : { _tag: "Expired" };
};

const describe = ({ expiresAt, id, name, number, system }: Row) =>
  WorkRequest.make({ browser: { name, system }, expiresAt, id, number });

/** What became of the request of this browser. */
export const workRequestOf = Effect.fn("workRequestOf")(function* (
  session: Session
) {
  const row = yield* first(
    `SELECT ${COLUMNS} FROM work_request WHERE session = ?1`,
    session
  );
  return statusOf(row, yield* Clock.currentTimeMillis);
});

/** Removes the ones too old to tell anyone. Returns the statement, to batch it. */
export const forgetOldRequests = (now: number) =>
  env.IDENTITY.prepare("DELETE FROM work_request WHERE expires_at < ?1").bind(
    now - MEMORY_MILLIS
  );

/** Asks for this browser, unless its request still waits. */
export const askForWork = Effect.fn("askForWork")(function* (
  session: Session,
  { name, system }: BrowserDescription,
  /** Where from. See `networkOf`. */
  network: string
) {
  const status = yield* workRequestOf(session);
  if (status._tag === "Waiting") {
    return status;
  }
  yield* countAttempt("work-request", network, env.LIMITS.address.workRequests);
  const now = yield* Clock.currentTimeMillis;
  yield* Effect.promise(() =>
    env.IDENTITY.batch([
      forgetOldRequests(now),
      env.IDENTITY.prepare("DELETE FROM work_request WHERE session = ?1").bind(
        session
      ),
      env.IDENTITY.prepare(
        `INSERT INTO work_request
          (session, id, code, number, name, system, expires_at)
          VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
      ).bind(
        session,
        newId(),
        digits(8),
        digits(2),
        name,
        system,
        now + REQUEST_MILLIS
      ),
    ])
  );
  return yield* workRequestOf(session);
});

/** The request that a QR code names, while this owner could answer it. */
export const openRequest = Effect.fn("openRequest")(function* (
  id: string,
  owner: string
) {
  const row = yield* first(
    `SELECT ${COLUMNS} FROM work_request WHERE id = ?3 AND ${OPEN}`,
    yield* Clock.currentTimeMillis,
    owner,
    id
  );
  return row ? describe(row) : yield* new RequestGone();
});

/** The same, by its code. */
export const findRequest = Effect.fn("findRequest")(function* (
  code: string,
  owner: string
) {
  yield* countAttempt("work-code", owner, env.LIMITS.person.workCodes);
  const row = yield* first(
    `SELECT ${COLUMNS} FROM work_request WHERE code = ?3 AND ${OPEN}`,
    yield* Clock.currentTimeMillis,
    owner,
    code
  );
  return row ? describe(row) : yield* new RequestGone();
});

/**
 * Takes a request for this owner, so that nobody else can answer it. The same
 * owner may take it again, in case giving the access failed.
 */
export const takeRequest = Effect.fn("takeRequest")(function* (
  id: string,
  owner: string
) {
  const row = yield* first(
    `UPDATE work_request SET owner = ?2 WHERE id = ?3 AND ${OPEN}
      RETURNING ${COLUMNS}`,
    yield* Clock.currentTimeMillis,
    owner,
    id
  );
  return row ?? (yield* new RequestGone());
});

/** Tells the browser it is in. The last step, once the access exists. */
export const closeApproved = Effect.fn("closeApproved")(function* (
  { id, session }: Row,
  owner: string
) {
  const now = yield* Clock.currentTimeMillis;
  const lead = yield* leadToOwner(session, owner);
  yield* Effect.promise(() =>
    env.IDENTITY.batch([
      lead,
      env.IDENTITY.prepare(
        "UPDATE work_request SET approved_at = ?1 WHERE id = ?2"
      ).bind(now, id),
    ])
  );
});

export const refuseRequest = Effect.fn("refuseRequest")(function* (
  id: string,
  owner: string
) {
  const row = yield* first(
    `UPDATE work_request SET owner = ?2, refused_at = ?1
      WHERE id = ?3 AND ${OPEN} RETURNING ${COLUMNS}`,
    yield* Clock.currentTimeMillis,
    owner,
    id
  );
  if (!row) {
    return yield* new RequestGone();
  }
});
