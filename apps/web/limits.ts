/**
 * Every limit of what an address or a person may use. They are far above what
 * writing takes, a queue from days without signal included, and only stop a
 * script or a broken browser. Reaching one never costs text: the browser keeps
 * it, says so and tries again.
 *
 * They do not divide the daily quota of the Cloudflare account, which everyone
 * shares. See docs/setup.md.
 *
 * cloudflare.config.ts hands them to the Worker, which cannot import a file that
 * the configuration imports.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const limits = {
  /**
   * Of an address that a whole office, school or mobile network may share. Only
   * a script reaches these, and it then stands in the way of everyone who shares
   * the address. ADR 0010 says why Pingo does not tell them apart. A sign-in
   * that starts writes 5 rows in D1 and a QR code 6, so one address that never
   * stops takes some 70,000 of the 100,000 rows of a day.
   */
  address: {
    /** Accounts that new people open. */
    accounts: { millis: DAY, most: 100 },
    /** Requests to the API, counted by Cloudflare. The period is in seconds. */
    requests: { limit: 6000, period: 60 as const },
    /** Sign-ins that start. */
    signIns: { millis: HOUR, most: 400 },
    /** QR codes that work computers ask for. */
    workRequests: { millis: HOUR, most: 150 },
  },
  /** Of one person, through all their browsers. */
  person: {
    collections: 500,
    labels: 1000,
    notes: 10_000,
    /**
     * Counted by Cloudflare. The period is in seconds. Each work browser has as
     * many of its own, so that one that lost its access takes none from the
     * person.
     */
    requests: { limit: 1500, period: 60 as const },
    /** Eleven hours of writing without a stop. Each one is written to disk. */
    savesPerDay: 10_000,
    /**
     * Of all titles and bodies, or some five thousand pages. Every connection
     * starts with all of it, in an object that has 128 MB of memory.
     */
    textBytes: 10_000_000,
    /** Codes of work computers typed by hand. There are a hundred million. */
    workCodes: { millis: 10 * 60 * 1000, most: 10 },
  },
};
