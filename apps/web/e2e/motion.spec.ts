import type { Page } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";

/** What draws the moving Pingo. The server sends it as one file per module. */
const MOTION = "**/mascot/src/live/index.ts";

const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const flightOf = (page: Page) =>
  page.getByRole("button", { name: "Dar uma volta com o Pingo" });
/** Pingo in the header, once the part that moves draws him. */
const movingFace = (page: Page) =>
  page.locator("[data-pingo=header][data-live]:visible");

test("asks for the motion only when the editor takes text, and never waits for it", async ({
  phone,
}) => {
  const page = await phone.newPage();
  const asked = Promise.withResolvers<boolean>();
  const release = Promise.withResolvers<void>();
  await page.route(MOTION, async (route) => {
    asked.resolve(
      await page.evaluate(() => document.activeElement?.tagName === "TEXTAREA")
    );
    await release.promise;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  expect(await asked.promise).toBe(true);

  await page.keyboard.type("Antes de o Pingo se mexer");
  await expect(bodyOf(page)).toHaveValue("Antes de o Pingo se mexer");
  await expect(movingFace(page)).toHaveCount(0);

  release.resolve();
  await expect(movingFace(page)).toBeVisible();
  await expect(bodyOf(page)).toHaveValue("Antes de o Pingo se mexer");
});

test("typing ends the flight without losing a letter", async ({ phone }) => {
  const page = await phone.newPage();
  await page.goto("/");
  await expect(movingFace(page)).toBeVisible();
  const plane = page.locator("[data-pingo-scene] > div").first();
  const whereItIs = () =>
    plane.evaluate((node) => getComputedStyle(node).transform);
  const resting = await whereItIs();

  await flightOf(page).tap();
  await expect.poll(whereItIs).not.toBe(resting);
  await expect(bodyOf(page)).toBeFocused();
  await page.keyboard.type("No meio do voo");

  await expect(bodyOf(page)).toHaveValue("No meio do voo");
  await expect(flightOf(page)).toBeHidden();
});

test("with less motion Pingo holds still poses and the words say the same", async ({
  openBrowser,
  owner,
}) => {
  const calm = await openBrowser(owner, { ...PHONE, reducedMotion: "reduce" });
  const page = await calm.newPage();
  await page.goto("/");
  await expect(movingFace(page)).toBeVisible();
  await expect(flightOf(page)).toBeHidden();

  await calm.setOffline(true);
  await page.keyboard.type("Sem sinal");
  await expect(
    page.getByRole("status").filter({ hasText: "Pendente" })
  ).toBeVisible();
  const face = () => movingFace(page).screenshot();
  await expect.poll(async () => (await face()).equals(await face())).toBe(true);
  await expect(bodyOf(page)).toHaveValue("Sem sinal");
});
