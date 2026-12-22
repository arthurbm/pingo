/** Where this browser keeps the language its visitor chose. */
export const LANGUAGE_KEY = "pingo-language";

/**
 * Runs in the head, before anything is painted. The Worker answers `/` and lost
 * addresses in the language of the browser and cannot know of a choice, so a
 * different one is applied here. `/pt/` and `/en/` always show what they say.
 */
export const KEEP_LANGUAGE = `if (!/^\\/(pt|en)(\\/|$)/.test(location.pathname)) {
  try {
    const chosen = localStorage.getItem("${LANGUAGE_KEY}");
    const root = document.documentElement;
    if (["pt", "en"].includes(chosen) && !root.lang.startsWith(chosen)) {
      root.hidden = true;
      location.replace("/" + chosen + location.pathname + location.search + location.hash);
    }
  } catch {}
}`;
