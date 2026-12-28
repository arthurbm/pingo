/** Remembers the owner who trusts this browser, so it can open offline. */
const MARKER = "pingo-personal-owner";

/** Storage can be blocked. Then every opening asks the server first. */
export const marker = {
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
