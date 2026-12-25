import type { Page } from "@playwright/test";
import { openBoth, SERVER } from "./at-work.ts";
import { expect, test } from "./browsers.ts";
import { gridOf, startNote } from "./computer.ts";
import { asPage } from "./people.ts";

/**
 * What moves and what may not is in `test/plan-moves.test.ts` and
 * `test/moves.test.ts`. Here is what only a page can show.
 */

const rowOf = (page: Page, name: string) =>
  gridOf(page).getByRole("listitem").filter({ hasText: name });
/** Copies of cards that fade. No role finds them, on purpose. */
const pictures = (page: Page) => page.locator("[data-pictures] > *");

/** Holds every movement where it starts, for as long as a test looks. */
const hold = async (page: Page) => {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Animation.enable");
  await devtools.send("Animation.setPlaybackRate", { playbackRate: 0.001 });
};

test("no picture of a note stays at work once it leaves, even halfway", async ({
  openBrowser,
}) => {
  test.setTimeout(60_000);
  const { app, work } = await openBoth(openBrowser);
  await startNote(work);
  await work.keyboard.type("ata que some");
  await expect(work.getByText("Salvo", { exact: true })).toBeVisible();
  await work.getByRole("link", { name: "Concluir" }).click();
  await expect(rowOf(work, "ata que some")).toBeVisible();
  const id = await rowOf(work, "ata que some").getAttribute("data-item");
  await hold(work);

  // Work put it away itself and may still find it, so its card may fade.
  await rowOf(work, "ata que some").hover();
  await work.getByRole("button", { exact: true, name: "Arquivar" }).click();
  await expect(rowOf(work, "ata que some")).toHaveCount(0);
  await expect(pictures(work)).toContainText("ata que some");

  // The phone takes the note away while the card still fades.
  const thrown = await app.request.put(`${SERVER}/api/notes/${id}/state`, {
    data: { operationId: crypto.randomUUID(), state: "trashed" },
    headers: await asPage(app.request, SERVER),
  });
  expect(thrown.ok(), await thrown.text()).toBe(true);
  await expect(pictures(work)).toHaveCount(0);
  await expect(work.getByText("ata que some")).toHaveCount(0);
});
