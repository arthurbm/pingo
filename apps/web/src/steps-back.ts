import { AppRoute } from "#routes";

/**
 * What the Back button leads to. The browser's history says it, where the
 * browser lets a page read that. Elsewhere there is never anything behind.
 */

const GRID = AppRoute.Home.href();

/** The grid has two addresses. */
export const isGrid = (path: string) =>
  path === GRID || path === AppRoute.Notes.href();
const isSame = (a: string, b: string) => a === b || (isGrid(a) && isGrid(b));

/** The nearest one is the last. */
const entriesBehind = () => {
  const { navigation } = window;
  const here = navigation?.currentEntry?.index;
  return here === undefined ? [] : navigation.entries().slice(0, here);
};

/** What this page showed there. Another page would load the app again. */
const pathOf = (entry: NavigationHistoryEntry | undefined) =>
  entry?.sameDocument && entry.url !== null
    ? new URL(entry.url).pathname
    : undefined;

/** The address that one step back leads to. */
export const pathBehind = () => pathOf(entriesBehind().at(-1));

/** Where this page was last at this address. */
const lastAt = (path: string) =>
  entriesBehind().findLast((entry) => {
    const at = pathOf(entry);
    return at !== undefined && isSame(at, path);
  });

/** What to open on the grid once the browser is there. See `slipOnGrid`. */
let slipping: {
  readonly address: () => string;
  readonly state: unknown;
} | null = null;

const land = (event: PopStateEvent) => {
  const slip = slipping;
  slipping = null;
  if (slip && isGrid(location.pathname)) {
    event.stopImmediatePropagation();
    history.pushState(slip.state, "", slip.address());
  }
};

/** Asked twice it still stops there, where a number of steps would go on. */
const travelTo = ({ key }: NavigationHistoryEntry) => {
  const { committed, finished } = window.navigation.traverseTo(key);
  // The person went somewhere else meanwhile.
  committed?.catch(() => {
    slipping = null;
  });
  finished?.catch(() => undefined);
};

/** Goes back to this address, if it is behind. Answers whether it is. */
export const goBackTo = (path: string) => {
  slipping = null;
  const entry = lastAt(path);
  if (entry) {
    travelTo(entry);
  }
  return entry !== undefined;
};

/**
 * Takes away what is between this and the grid, so one step back leads there.
 * The browser goes to the grid and forward again, and nobody else hears of it:
 * the page stays as it is, with its cursor. `address` says where it is by then,
 * which can be another **Note**.
 */
export const slipOnGrid = (address: () => string) => {
  const grid = lastAt(GRID);
  if (slipping || !grid || grid.key === entriesBehind().at(-1)?.key) {
    return;
  }
  slipping = { address, state: history.state };
  travelTo(grid);
};

/** Whether this is a reload, or a page that the person came back to. */
const wasHere = () => {
  const [load] = performance.getEntriesByType("navigation");
  return (
    load instanceof PerformanceNavigationTiming && load.type !== "navigate"
  );
};

/**
 * Opens the page at this address with the grid behind it. It goes before the
 * router, which reads the address.
 */
export const openOnGrid = (path: string) => {
  // Whoever listens first can keep a step from the router.
  addEventListener("popstate", land);
  const asked = path === location.pathname;
  const { navigation } = window;
  const has = navigation ? lastAt(GRID) !== undefined : wasHere();
  if (asked && (has || isGrid(path))) {
    return;
  }
  const address = asked ? location.href : path;
  history.replaceState(null, "", GRID);
  if (!isGrid(path)) {
    history.pushState(null, "", address);
  }
};
