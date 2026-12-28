import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

/** Everything in one part of a database of the app, as text. */
const contentsOf = (page: Page, database: string, store: string) =>
  page.evaluate(
    ([name, part]) =>
      new Promise<string>((resolve) => {
        const opening = indexedDB.open(name);
        // Looking must not make one that is not there yet.
        opening.addEventListener("upgradeneeded", () =>
          opening.transaction?.abort()
        );
        opening.addEventListener("error", () => resolve(""));
        opening.addEventListener("success", () => {
          const { result } = opening;
          const reading = result.transaction(part).objectStore(part).getAll();
          reading.addEventListener("success", () => {
            result.close();
            resolve(JSON.stringify(reading.result));
          });
        });
      }),
    [database, store] as const
  );

/** What the device keeps of the notes, or of where the person was, as text. */
export const onDevice = (page: Page, store: "notes" | "places" = "notes") =>
  contentsOf(page, "pingo", store);

/** Waits until the copy of the active **Notes** has this. See ADR 0012. */
export const copiedOnDevice = (page: Page, text: string) =>
  expect.poll(() => contentsOf(page, "pingo-active", "notes")).toContain(text);

/** Waits until the device holds this, so the page may go away. */
export const keptOnDevice = (
  page: Page,
  text: string,
  store?: "notes" | "places"
) => expect.poll(() => onDevice(page, store)).toContain(text);

/** The app leaves the screen and comes back later. */
export const away = async (page: Page, millis: number) => {
  const turn = (state: "hidden" | "visible") =>
    page.evaluate((visibility) => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: visibility,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await turn("hidden");
  await page.clock.fastForward(millis);
  await turn("visible");
};
