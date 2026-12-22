import type { CurrentBrowser } from "@pingo/domain";
import { PingoApi } from "@pingo/domain";
import { Context, Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";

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
      if (owner === undefined) {
        localStorage.removeItem(MARKER);
      } else {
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
 * on the device. The server decides it. A restricted browser is never
 * `personal`.
 *
 * `owner` names whose text this page holds for as long as it is open. An
 * expired login does not change it, so the text waits for the same owner.
 */
export class ThisBrowser extends Context.Service<
  ThisBrowser,
  {
    readonly checkSignIn: Effect.Effect<SignIn>;
    readonly owner: string;
    readonly personal: boolean;
  }
>()("pingo/ThisBrowser") {}

/** What keeps the notes closed, and so what the entry screens start with. */
export type Closed =
  CurrentBrowser["status"]["_tag"] | "SignedOut" | "Unreachable";

/** Whether nothing is left to do before the notes. */
const isReady = ({ status }: CurrentBrowser) =>
  status._tag === "Trusted" && status.recoveryCodeStored;

/** Remembers what the server said for the next opening. */
const settle = (current: CurrentBrowser) =>
  marker.set(current.personal && isReady(current) ? current.owner : undefined);

/** What is on screen belongs to someone who no longer has access here. */
const reopenUnless = (owner: string) => (current: CurrentBrowser) =>
  Effect.sync(() => {
    settle(current);
    if (current.owner !== owner || !isReady(current)) {
      location.reload();
    }
  });

const open = (owner: string, personal: boolean) =>
  ThisBrowser.of({
    checkSignIn: askServer.pipe(
      Effect.tap((current) =>
        // Someone else's login leaves this page as it is, with its text.
        current.owner === owner ? reopenUnless(owner)(current) : Effect.void
      ),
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

/** Forgets the owner. For signing out, not for an expired login. */
export const forgetOwner = Effect.sync(() => marker.set(undefined));

/**
 * Finds out whose browser this is, or fails with what keeps it closed. A
 * browser that was personal opens at once, with or without a connection, and
 * checks with the server afterwards. Any other one waits for the server, and so
 * does one where somebody asked to sign in.
 */
export const identifyBrowser = Effect.fnUntraced(function* (options: {
  readonly signingIn: boolean;
}): Effect.fn.Return<ThisBrowser["Service"], Closed> {
  const remembered = options.signingIn ? undefined : marker.get();
  if (remembered === undefined) {
    const current = yield* askServer;
    settle(current);
    return isReady(current)
      ? open(current.owner, current.personal)
      : yield* Effect.fail(current.status._tag);
  }
  yield* askServer.pipe(
    Effect.flatMap(reopenUnless(remembered)),
    Effect.ignore,
    Effect.forkDetach
  );
  return open(remembered, true);
});
