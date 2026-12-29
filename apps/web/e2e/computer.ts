import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

const BODY = /Note text|Texto da nota/u;
const NEW = /New note|Nova nota/u;
const NOTES = /^(?:Notes|Notas)$/u;

/** The grid, which is where the app opens. */
export const gridOf = (page: Page) =>
  page.getByRole("navigation", { name: NOTES });

/** A new **Note**, from the grid. */
export const startNote = async (page: Page) => {
  await page.getByRole("button", { name: NEW }).click();
  const body = page.getByRole("textbox", { name: BODY });
  await expect(body).toBeFocused();
  if ((page.viewportSize()?.width ?? 0) < 768) {
    // It fills a phone, a moment after it opened.
    await expect(gridOf(page)).toBeHidden();
  }
  return body;
};

/** Pingo's menu, and what a person seldom needs in it. */
export const openSettings = async (page: Page) => {
  await page.getByRole("button", { name: "Pingo, menu" }).click();
  await page.getByRole("menuitem", { name: "Ajustes" }).click();
};

/** Closes the **Note** on a phone, with the arrow at the top. */
export const backToNotes = async (page: Page) => {
  await page.getByRole("link", { name: "Voltar às notas" }).click();
  await expect(page.getByRole("textbox", { name: BODY })).toBeHidden();
};

/** Until the app is open. */
export const inTheApp = (page: Page) => expect(gridOf(page)).toBeVisible();
