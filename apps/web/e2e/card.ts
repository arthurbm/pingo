import type { Page } from "@playwright/test";

const MORE = /^(?:More actions|Mais ações)$/u;

/** A **Note** in the list of a phone or on the grid of a computer. */
export const rowOf = (page: Page, text: string) =>
  page.getByRole("listitem").filter({ hasText: text });

/** Picks something from the menu of a **Note** in a list. */
export const pick = async (page: Page, text: string, action: string) => {
  await rowOf(page, text).hover();
  await rowOf(page, text).getByRole("button", { name: MORE }).click();
  await page.getByRole("menuitem", { exact: true, name: action }).click();
};

/** Picks something from the menu of the **Note** a phone is reading. */
export const pickHere = async (page: Page, action: string) => {
  await page.getByRole("article").getByRole("button", { name: MORE }).click();
  await page.getByRole("menuitem", { exact: true, name: action }).click();
};
