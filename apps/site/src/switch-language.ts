import { LANGUAGE_KEY } from "./language.ts";

/** Remembers the language someone chose, for their next visit to the root. */
for (const link of document.querySelectorAll<HTMLElement>("[data-language]")) {
  link.addEventListener("click", () => {
    try {
      localStorage.setItem(LANGUAGE_KEY, link.dataset.language ?? "");
    } catch {
      // Without storage the link still works. Only the memory is lost.
    }
  });
}
