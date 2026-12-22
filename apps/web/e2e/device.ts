import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

/** What the device keeps of the notes, or of where the person was, as text. */
export const onDevice = (page: Page, store: "notes" | "places" = "notes") =>
  page.evaluate(
    (name) =>
      new Promise<string>((resolve) => {
        const opening = indexedDB.open("pingo");
        opening.addEventListener("success", () => {
          const { result } = opening;
          const reading = result.transaction(name).objectStore(name).getAll();
          reading.addEventListener("success", () => {
            result.close();
            resolve(JSON.stringify(reading.result));
          });
        });
      }),
    store
  );

/** Waits until the device holds this, so the page may go away. */
export const keptOnDevice = (
  page: Page,
  text: string,
  store?: "notes" | "places"
) => expect.poll(() => onDevice(page, store)).toContain(text);
