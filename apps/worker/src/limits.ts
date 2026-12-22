/**
 * Every limit of what an address or a person may use. They are far above what
 * writing takes, a queue from days without signal included, and only stop a
 * script or a broken browser. Reaching one never costs text: the browser keeps
 * it, says so and tries again.
 *
 * They do not divide the daily quota of the Cloudflare account, which everyone
 * shares. See docs/setup.md.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Of an address that a whole office, school or mobile network may share. */
export const PER_ADDRESS = {
  /** Accounts that new people open. */
  accounts: { millis: DAY, most: 100 },
  /** Requests to the API, counted by Cloudflare. The period is in seconds. */
  requests: { limit: 3000, period: 60 },
  /** Sign-ins that start. */
  signIns: { millis: HOUR, most: 200 },
  /** QR codes that work computers ask for. */
  workRequests: { millis: HOUR, most: 60 },
} as const;

/** Of one person, through all their browsers. */
export const PER_PERSON = {
  collections: 500,
  notes: 10_000,
  /** Counted by Cloudflare. The period is in seconds. */
  requests: { limit: 1500, period: 60 },
  /** Eleven hours of writing without a stop. Each one is written to disk. */
  savesPerDay: 10_000,
  /**
   * Of all titles and bodies, or some five thousand pages. Every connection
   * starts with all of it, in an object that has 128 MB of memory.
   */
  textBytes: 10_000_000,
  /** Codes of work computers typed by hand. There are a hundred million. */
  workCodes: { millis: 10 * 60 * 1000, most: 10 },
} as const;

const GROUPS = 8;

/**
 * What counts as one address. A home or a phone gets a whole /64 of IPv6, and
 * could otherwise use a new address for every request.
 */
export const networkOf = (request: { readonly headers: Headers }) => {
  const address = request.headers.get("cf-connecting-ip") ?? "";
  if (!address.includes(":")) {
    return address;
  }
  const [start = "", end] = address.split("::");
  const before = start.split(":").filter(Boolean);
  const after = end?.split(":").filter(Boolean) ?? [];
  const zeros = Array.from(
    { length: GROUPS - before.length - after.length },
    () => "0"
  );
  return [...before, ...zeros, ...after]
    .slice(0, GROUPS / 2)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
};
