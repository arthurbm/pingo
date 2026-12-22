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
  /** Of an address that a whole office, school or mobile network may share. */
  address: {
    /** Accounts that new people open. */
    accounts: { millis: DAY, most: 100 },
    /** Requests to the API, counted by Cloudflare. The period is in seconds. */
    requests: { limit: 3000, period: 60 as const },
    /** Sign-ins that start. */
    signIns: { millis: HOUR, most: 200 },
    /** QR codes that work computers ask for. */
    workRequests: { millis: HOUR, most: 60 },
  },
  /** Of one person, through all their browsers. */
  person: {
    collections: 500,
    notes: 10_000,
    /** Counted by Cloudflare. The period is in seconds. */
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
