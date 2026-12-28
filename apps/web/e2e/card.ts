import type { Page } from "@playwright/test";

const MORE = /^(?:More actions|Mais ações)$/u;

/** The card of a **Note** on the grid. */
export const rowOf = (page: Page, text: string) =>
  page.getByRole("listitem").filter({ hasText: text });

/** Picks something from the menu of a **Note** on the grid. */
export const pick = async (page: Page, text: string, action: string) => {
  if ((page.viewportSize()?.width ?? 0) < 768) {
    // What a phone says when a finger stays on the card.
    await rowOf(page, text).getByRole("link").dispatchEvent("contextmenu");
  } else {
    await rowOf(page, text).hover();
    await rowOf(page, text).getByRole("button", { name: MORE }).click();
  }
  await page.getByRole("menuitem", { exact: true, name: action }).click();
};

/** Picks something from the menu of the **Note** a phone is reading. */
export const pickHere = async (page: Page, action: string) => {
  await page.getByRole("article").getByRole("button", { name: MORE }).click();
  await page.getByRole("menuitem", { exact: true, name: action }).click();
};
