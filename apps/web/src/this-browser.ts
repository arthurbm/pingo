import type { CurrentBrowser } from "@pingo/domain";
import { PingoApi } from "@pingo/domain";
import { Context, Effect, Layer, Schedule } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { forgetSentNotes } from "#notes/note-database";
import { installOfflineShell, removeOfflineShell } from "#offline-shell";

/** Remembers the owner who trusts this browser, so it can open offline. */
const MARKER = "pingo-personal-owner";

/** Storage can be blocked. Then every opening asks the server first. */
const marker = {
  get: () => {
    try {
      return localStorage.getItem(MARKER) ?? undefined;
    } catch {
      // Reads as a browser nobody trusted yet, so the server is asked first.
    }
  },
  set: (owner: string | undefined) => {
    try {
      localStorage.removeItem(MARKER);
      if (owner !== undefined) {
        localStorage.setItem(MARKER, owner);
      }
    } catch {
      // Nothing was remembered, which is the safe outcome.
    }
  },
};

/** Who the server says is signed in here, or why it did not say. */
const askServer: Effect.Effect<CurrentBrowser, "SignedOut" | "Unreachable"> =
  HttpApiClient.make(PingoApi, { baseUrl: location.origin }).pipe(
    Effect.flatMap((api) => api.browser.current()),
    Effect.timeout("10 seconds"),
    Effect.mapError((error) =>
      error._tag === "Unauthenticated" ? "SignedOut" : "Unreachable"
    ),
    Effect.provide(
      FetchHttpClient.layer.pipe(
        Layer.provide(
          Layer.succeed(FetchHttpClient.RequestInit, { cache: "no-store" })
        )
      )
    )
  );

/** Whether the owner of this page is still the one signed in. */
export type SignIn = "current" | "expired" | "unknown";

/**
 * Whose browser this is. `personal` is the one condition for keeping anything
 * on the device: the service worker, notes in IndexedDB and where the person
 * was. The server decides it. A restricted browser is never `personal`.
 *
 * `owner` names whose text this page holds for as long as it is open. An
 * expired login does not change it, so the text waits for the same owner.
 */
export class ThisBrowser extends Context.Service<
  ThisBrowser,
  {
    readonly checkSignIn: Effect.Effect<SignIn>;
    /** `undefined` when nobody is signed in. */
    readonly owner: string | undefined;
    readonly personal: boolean;
  }
>()("pingo/ThisBrowser") {}

const make = ({
  owner,
  personal,
}: {
  readonly owner: string | undefined;
  readonly personal: boolean;
}) =>
  ThisBrowser.of({
    checkSignIn: askServer.pipe(
      Effect.match({
        onFailure: (reason) =>
          reason === "SignedOut" ? "expired" : ("unknown" as const),
        onSuccess: (current) =>
          current.owner === owner ? ("current" as const) : "expired",
      })
    ),
    owner,
    personal,
  });

/** Starts or stops keeping things here, as the server says. */
const settle = ({ owner, personal }: CurrentBrowser) => {
  marker.set(personal ? owner : undefined);
  if (personal) {
    installOfflineShell();
  } else {
    // A browser that never was personal has nothing to remove.
    removeOfflineShell().catch(() => undefined);
    forgetSentNotes().catch(() => undefined);
  }
};

/**
 * Finds out whose browser this is. A browser that was personal opens at once,
 * with or without a connection, and checks with the server afterwards. Any
 * other one waits for the server.
 */
export const identifyBrowser = Effect.gen(function* () {
  const remembered = marker.get();
  if (remembered === undefined) {
    const current = yield* askServer.pipe(
      Effect.retry({
        schedule: Schedule.spaced("2 seconds"),
        while: (reason) => reason === "Unreachable",
      }),
      Effect.tap((answer) => Effect.sync(() => settle(answer))),
      Effect.orElseSucceed(() => ({ owner: undefined, personal: false }))
    );
    return make(current);
  }
  yield* askServer.pipe(
    Effect.tap((current) =>
      Effect.sync(() => {
        settle(current);
        if (current.owner !== remembered || !current.personal) {
          // Someone else signed in, or this browser is no longer trusted. What
          // is on screen belongs to the remembered owner.
          location.reload();
        }
      })
    ),
    Effect.ignore,
    Effect.forkDetach
  );
  return make({ owner: remembered, personal: true });
});
