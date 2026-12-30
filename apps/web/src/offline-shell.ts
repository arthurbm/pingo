/**
 * What makes Pingo installable and lets it open offline. Only `this-browser.ts`
 * calls these, because a restricted browser must have neither.
 */

import { Deferred, Effect } from "effect";
import { appearance } from "#appearance/appearance";

const replaced = Deferred.makeUnsafe<void>();

/**
 * Waits until the device keeps a newer version than the one on this page. The
 * page goes on with the old one until it loads again, and a phone can bring the
 * same page back for days. See `new-version.ts`.
 */
export const newVersion = Deferred.await(replaced);
const foundNewer = () => {
  Deferred.doneUnsafe(replaced, Effect.void);
};

/** Hears of a newer version, whichever window of this browser found it. */
const followVersions = (registration: ServiceWorkerRegistration) => {
  // The first worker takes over no page that is open already, so a change of
  // it is always a newer one.
  navigator.serviceWorker.addEventListener("controllerchange", foundNewer);
  // The page that installed the first one has none that could change.
  registration.addEventListener("updatefound", () => {
    const { active, installing } = registration;
    installing?.addEventListener("statechange", () => {
      if (active && installing.state === "activated") {
        foundNewer();
      }
    });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      // Without a connection, the next time will do.
      registration.update().catch(() => undefined);
    }
  });
};

let following = false;

export const installOfflineShell = () => {
  // Without the link, a restricted browser never offers to install the app.
  if (!document.querySelector("link[rel=manifest]")) {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = appearance.manifest();
    document.head.append(link);
  }
  // The development server has no built files to keep.
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => {
        if (!following) {
          following = true;
          followVersions(registration);
        }
        return registration.update();
      })
      // The app works online without it. The next opening tries again.
      .catch(() => undefined);
  }
};

export const removeOfflineShell = async () => {
  if (!("serviceWorker" in navigator)) {
    return;
  }
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((found) => found.unregister()));
  const names = await caches.keys();
  await Promise.all(names.map((name) => caches.delete(name)));
};
