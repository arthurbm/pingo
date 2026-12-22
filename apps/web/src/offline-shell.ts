/**
 * What makes Pingo installable and lets it open offline. Only `this-browser.ts`
 * calls these, because a restricted browser must have neither.
 */

import { appearance } from "#appearance/appearance";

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
      .then((registration) => registration.update())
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
