/// <reference lib="webworker" />

/**
 * Opens the app without a connection, and nothing else. It keeps the files of
 * one build, which hold no personal data, and never touches `/api`: those
 * responses are private and a sign-in callback must reach the Worker.
 *
 * Only a trusted personal browser registers it. See `offline-shell.ts`.
 */

/** Both are set by `service-worker-plugin.ts`. */
declare const __SHELL_FILES__: readonly string[];
declare const __SHELL_VERSION__: string;

const worker = self as unknown as ServiceWorkerGlobalScope;
const PREFIX = "pingo-shell-";
const cacheName = PREFIX + __SHELL_VERSION__;

const install = async () => {
  const cache = await caches.open(cacheName);
  await cache.addAll(
    __SHELL_FILES__.map((file) => new Request(file, { cache: "reload" }))
  );
  // Safe because the app is one script that is already running in any open
  // window. Only the moving face loads later (packages/mascot), and a window
  // that cannot find it any more keeps the still one.
  await worker.skipWaiting();
};

const activate = async () => {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(PREFIX) && name !== cacheName)
      .map((name) => caches.delete(name))
  );
};

/** The screens in `routes.ts`. The Worker answers every other address. */
const isScreen = (pathname: string) =>
  pathname === "/" ||
  pathname === "/allow" ||
  pathname.startsWith("/allow/") ||
  pathname === "/browsers" ||
  pathname === "/collections" ||
  pathname === "/notes" ||
  pathname.startsWith("/notes/") ||
  pathname === "/trash";

/** The kept file that answers a request, or `undefined` to leave it alone. */
const shellFile = ({ method, mode, url }: Request): string | undefined => {
  const { origin, pathname } = new URL(url);
  if (method !== "GET" || origin !== worker.location.origin) {
    return;
  }
  if (mode === "navigate") {
    return isScreen(pathname) ? "/" : undefined;
  }
  return __SHELL_FILES__.includes(pathname) ? pathname : undefined;
};

worker.addEventListener("install", (event) => event.waitUntil(install()));
worker.addEventListener("activate", (event) => event.waitUntil(activate()));
worker.addEventListener("fetch", (event) => {
  const file = shellFile(event.request);
  if (file !== undefined) {
    event.respondWith(
      caches
        .match(file, { cacheName })
        .then((kept) => kept ?? fetch(event.request))
    );
  }
});
