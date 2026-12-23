import type { BrowserStatus, CurrentBrowser } from "@pingo/domain";
import { PingoApi } from "@pingo/domain";
import { Context, Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { appearance } from "#appearance/appearance";
import { firstDelivery } from "#notes/first-delivery";
import { knownCollections } from "#notes/known-collections";
import {
  forgetAllNotes,
  forgetNotesOf,
  forgetSentNotes,
} from "#notes/note-database";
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

/**
 * Only to ask whose browser this is, before anyone knows. A page that has an
 * owner reaches the server through `Server`.
 */
const client = HttpApiClient.make(PingoApi, { baseUrl: location.origin });
const http = FetchHttpClient.layer.pipe(
  Layer.provide(
    Layer.succeed(FetchHttpClient.RequestInit, { cache: "no-store" })
  )
);
/** Why the server did not say. A number is how many seconds a limit lasts. */
type Silence = number | "SignedOut" | "Unreachable";
const reasonOf = (error: {
  readonly _tag: string;
  readonly seconds?: number;
}): Silence => {
  if (error._tag === "TooManyAttempts" && error.seconds !== undefined) {
    return error.seconds;
  }
  return error._tag === "Unauthenticated" ? "SignedOut" : "Unreachable";
};

/** Who the server says is signed in here, or why it did not say. */
export const askServer: Effect.Effect<CurrentBrowser, Silence> = client.pipe(
  Effect.flatMap((api) => api.browser.current()),
  Effect.timeout("10 seconds"),
  Effect.mapError(reasonOf),
  Effect.provide(http)
);

/** Makes this a personal browser of whoever just signed in with Google. */
const enter: Effect.Effect<CurrentBrowser, Silence> = client.pipe(
  Effect.flatMap((api) => api.browser.enter()),
  Effect.timeout("10 seconds"),
  Effect.mapError(reasonOf),
  Effect.provide(http)
);

/**
 * Whether the owner of this page is still the one signed in. `left` is a
 * sign-out in another window of this browser. A work browser has no login: its
 * time is `over`, or its access `ended` before that. A number is a server that
 * is there and does not say it for that many seconds.
 */
export type SignIn =
  "current" | "ended" | "expired" | "left" | number | "over" | "unknown";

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
    readonly owner: string;
    readonly personal: boolean;
  }
>()("pingo/ThisBrowser") {}

/** What keeps the notes closed. */
export type Closed =
  | BrowserStatus
  | { readonly _tag: "Busy" }
  | { readonly _tag: "SignedOut" }
  | { readonly _tag: "Unreachable" };

/** What the entry screens start with. */
export interface Barrier {
  readonly closed: Closed;
  /** Whether it is a work browser, which only comes back with a QR code. */
  readonly restricted: boolean;
}
const barrier = (closed: Closed, restricted = false): Barrier => ({
  closed,
  restricted,
});

/** Whether nothing is left to do before the notes. */
const isReady = ({ status }: CurrentBrowser) =>
  status._tag === "Restricted" || status._tag === "Trusted";

/**
 * Stops keeping things here. Text the server never got stays on the device,
 * unread, until its owner is back: it is the only copy.
 */
const stopKeeping = async () => {
  marker.set(undefined);
  knownCollections.forget();
  // One failing must not spare the other.
  await Promise.allSettled([removeOfflineShell(), forgetSentNotes()]);
};

/** Whether another person uses this browser now, whose things must stay. */
const isOfSomebodyElse = (owner: string, user = marker.get()) =>
  user !== undefined && user !== owner;

/**
 * Leaves nothing of an owner who ended this browser's access, not even text
 * the server never got. Whoever holds the browser now must not find it. `user`
 * is whose browser it is by now.
 */
const forgetEverything = async (owner: string, user?: string) => {
  if (isOfSomebodyElse(owner, user)) {
    await Promise.allSettled([forgetNotesOf(owner)]);
    return;
  }
  marker.set(undefined);
  knownCollections.forget();
  appearance.forget();
  firstDelivery.forget();
  await Promise.allSettled([removeOfflineShell(), forgetAllNotes(owner)]);
};

/** The same, for the person who deleted the account from this very browser. */
export const eraseOwner = (owner: string) =>
  Effect.promise(() => forgetEverything(owner));

/**
 * Starts or stops keeping things here, as the server says to a page of `user`,
 * if it has an owner yet.
 */
const settle = (
  current: CurrentBrowser,
  user?: string
): Effect.Effect<void> => {
  if (current.status._tag === "Ended") {
    return Effect.promise(() => forgetEverything(current.owner, user));
  }
  if (current.restricted) {
    // Signing out of a personal browser keeps its colors for the way back in.
    appearance.forget();
    firstDelivery.forget();
  }
  if (!(current.personal && isReady(current))) {
    return Effect.promise(stopKeeping);
  }
  return Effect.sync(() => {
    marker.set(current.owner);
    installOfflineShell();
  });
};

/**
 * News of somebody who used this browser before the owner of a page. Their
 * notes go, and the page stays as it is: its own login is only over.
 */
const isOldEnd = (current: CurrentBrowser, owner: string) =>
  current.status._tag === "Ended" && current.owner !== owner;

const openPersonal = (owner: string) => {
  const isUnchanged = (current: CurrentBrowser) =>
    isReady(current) && current.personal;
  return ThisBrowser.of({
    checkSignIn: askServer.pipe(
      Effect.tap((current) =>
        isOldEnd(current, owner) ? settle(current, owner) : Effect.void
      ),
      Effect.tap((current) =>
        // Someone else's login leaves the page as it is, with its text.
        current.owner === owner && !isUnchanged(current)
          ? settle(current).pipe(
              Effect.andThen(Effect.sync(() => location.reload()))
            )
          : Effect.void
      ),
      Effect.match({
        onFailure: (reason): SignIn => {
          if (reason !== "SignedOut") {
            return typeof reason === "number" ? reason : "unknown";
          }
          // Signing out forgets the owner. An expired login does not.
          return marker.get() === undefined ? "left" : "expired";
        },
        onSuccess: (current) =>
          current.owner === owner ? ("current" as const) : "expired",
      })
    ),
    owner,
    personal: true,
  });
};

/**
 * A work browser only finds out. `NoteSync` acts on it, because it knows
 * whether there is text here that is nowhere else.
 */
const openWork = (owner: string) =>
  ThisBrowser.of({
    checkSignIn: askServer.pipe(
      Effect.match({
        onFailure: (reason): SignIn => {
          if (reason === "SignedOut") {
            return "ended";
          }
          return typeof reason === "number" ? reason : "unknown";
        },
        onSuccess: ({ owner: now, status }): SignIn => {
          if (now !== owner) {
            return "ended";
          }
          switch (status._tag) {
            case "AccessExpired":
              return "over";
            case "Restricted":
              return "current";
            default:
              return "ended";
          }
        },
      })
    ),
    owner,
    personal: false,
  });

const open = (owner: string, personal: boolean) =>
  personal ? openPersonal(owner) : openWork(owner);

/**
 * Forgets that this browser is of this owner. For signing out, not for an
 * expired login. Whoever signed in since keeps what is theirs.
 */
export const forgetOwner = (owner: string) =>
  Effect.promise(async () => {
    await (isOfSomebodyElse(owner)
      ? Promise.allSettled([forgetSentNotes(owner)])
      : stopKeeping());
  });

/**
 * Finds out whose browser this is, or fails with what keeps it closed. A
 * browser that was personal opens at once, with or without a connection, and
 * checks with the server afterwards. Any other one waits for the server, and so
 * does one where somebody asked to sign in.
 */
export const identifyBrowser = Effect.fnUntraced(function* (options: {
  readonly signingIn: boolean;
}): Effect.fn.Return<ThisBrowser["Service"], Barrier> {
  const remembered = options.signingIn ? undefined : marker.get();
  if (remembered === undefined) {
    const current = yield* askServer.pipe(
      Effect.flatMap((asked) =>
        asked.status._tag === "New" && !asked.restricted
          ? enter
          : Effect.succeed(asked)
      ),
      Effect.tapError((reason) =>
        // A window that was open during a sign-out may have kept more since.
        reason === "SignedOut" && marker.get() === undefined
          ? Effect.promise(stopKeeping)
          : Effect.void
      ),
      Effect.mapError((reason) =>
        barrier({ _tag: typeof reason === "number" ? "Busy" : reason })
      )
    );
    yield* settle(current);
    const user = marker.get();
    if (user !== undefined && isOldEnd(current, user)) {
      return yield* Effect.fail(barrier({ _tag: "SignedOut" }));
    }
    return isReady(current)
      ? open(current.owner, current.personal)
      : yield* Effect.fail(barrier(current.status, current.restricted));
  }
  yield* askServer.pipe(
    Effect.tap((current) => settle(current, remembered)),
    Effect.tap((current) =>
      Effect.sync(() => {
        if (isOldEnd(current, remembered)) {
          return;
        }
        if (
          current.owner !== remembered ||
          !(current.personal && isReady(current))
        ) {
          // Someone else signed in, or this browser is no longer trusted. What
          // is on screen belongs to the remembered owner.
          location.reload();
        }
      })
    ),
    Effect.ignore,
    Effect.forkDetach
  );
  return open(remembered, true);
});
