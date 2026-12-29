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

/** How long a new version leaves the connection to the app that opens. */
const UPDATE_PAUSE_MILLIS = 4000;

const PAGE = "/";
const ASSET = /\/assets\/[^"]+/gu;

/** Whether a page opens with the files of this build. */
const isOwnPage = (html: string) => {
  const named = html.match(ASSET) ?? [];
  return named.length > 0 && named.every((f) => __SHELL_FILES__.includes(f));
};

/**
 * Right after a deployment another version may answer. For a file it does not
 * know it can send its page, with a 200. The name of a file has a hash of what
 * is in it, so anything but a page is the right one.
 */
const fetchOwn = async (file: string) => {
  const response = await fetch(file, { cache: "reload" });
  const isPage = response.headers.get("content-type")?.startsWith("text/html");
  const isOwn =
    response.ok &&
    (file === PAGE
      ? isPage && isOwnPage(await response.clone().text())
      : !isPage);
  if (!isOwn) {
    throw new Error(`Another version answered ${file}`);
  }
  return { file, response };
};

/**
 * Keeps all files of this build or fails. Then the browser goes on with the
 * version it has, and the next opening of the app tries again.
 */
const install = async () => {
  if (worker.registration.active) {
    // Somebody just opened the version before, and waits for the notes.
    await new Promise((resolve) => {
      setTimeout(resolve, UPDATE_PAUSE_MILLIS);
    });
  }
  const files = await Promise.all(__SHELL_FILES__.map(fetchOwn));
  const cache = await caches.open(cacheName);
  await Promise.all(files.map((kept) => cache.put(kept.file, kept.response)));
  // Safe for a window that is already open. See ADR 0007.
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
  pathname === "/archive" ||
  pathname === "/browsers" ||
  pathname === "/collections" ||
  pathname === "/export" ||
  pathname === "/labels" ||
  pathname === "/new" ||
  pathname === "/notes" ||
  pathname.startsWith("/notes/") ||
  pathname === "/settings" ||
  pathname === "/trash";

/** The kept file that answers a request, or `undefined` to leave it alone. */
const shellFile = ({ method, mode, url }: Request): string | undefined => {
  const { origin, pathname } = new URL(url);
  if (method !== "GET" || origin !== worker.location.origin) {
    return;
  }
  if (mode === "navigate") {
    return isScreen(pathname) ? PAGE : undefined;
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
