const KEY = "pingo-first-delivery";

/**
 * Whether this browser already celebrated its first **Note** from another
 * device. A work browser keeps nothing, so it never gets here.
 */
export const firstDelivery = {
  forget: () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Then nothing was kept.
    }
  },
  /** Says whether this is the first one, and remembers it. */
  isFirst: () => {
    try {
      if (localStorage.getItem(KEY) !== null) {
        return false;
      }
      localStorage.setItem(KEY, "yes");
      return true;
    } catch {
      // Where storage is blocked it would come back every day.
      return false;
    }
  },
};
