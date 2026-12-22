import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

const BODY = /Note text|Texto da nota/u;
const NEW = /New note|Nova nota/u;
const NOTES = /^(?:Notes|Notas)$/u;

/** The grid, which is what a computer shows. */
export const gridOf = (page: Page) =>
  page.getByRole("navigation", { name: NOTES });

/** A new **Note** on a computer, which opens no editor by itself. */
export const startNote = async (page: Page) => {
  await page.getByRole("button", { name: NEW }).click();
  const body = page.getByRole("textbox", { name: BODY });
  await expect(body).toBeFocused();
  return body;
};

/** Until the app is open: ready to write on a phone, on the grid elsewhere. */
export const inTheApp = async (page: Page) => {
  const { width = 0 } = page.viewportSize() ?? {};
  await (width < 768
    ? expect(page.getByRole("textbox", { name: BODY })).toBeFocused()
    : expect(gridOf(page)).toBeVisible());
};
