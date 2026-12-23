import type { Page } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";

/** What draws the moving Pingo. The server sends it as one file per module. */
const MOTION = "**/mascot/src/live/index.ts";

const SLIDES = /Uma nota que desliza/u;

const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const flightOf = (page: Page) =>
  page.getByRole("button", { name: "Dar uma volta com o Pingo" });
/** Pingo in the header, once the part that moves draws him. */
const movingFace = (page: Page) =>
  page.locator("[data-pingo=header][data-live]:visible");
const openList = (page: Page) =>
  page.getByRole("link", { exact: true, name: "Notas" }).tap();
const back = (page: Page) =>
  page.getByRole("link", { name: "Voltar às notas" });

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

test("a note turns around halfway, and back leaves the list alone", async ({
  phone,
}) => {
  const page = await phone.newPage();
  await page.goto("/");
  await expect(bodyOf(page)).toBeFocused();
  await page.keyboard.type("Uma nota que desliza");
  await expect(
    page.getByRole("status").getByText("Salvo", { exact: true })
  ).toBeVisible();
  await openList(page);
  const row = page.getByRole("link", { name: SLIDES });

  // Each tap comes while the page still moves from the one before.
  await row.tap();
  await back(page).tap({ force: true });
  await row.tap({ force: true });
  await expect(back(page)).toHaveCount(1);
  await expect(back(page)).toBeInViewport({ ratio: 1 });

  await page.goBack();
  await expect(back(page)).toHaveCount(0);
  await expect(row).toBeInViewport();
});

test("the list slides back, unless the browser already did it", async ({
  phone,
}) => {
  const page = await phone.newPage();
  await page.goto("/");
  await expect(bodyOf(page)).toBeFocused();
  await page.keyboard.type("Uma nota que desliza");
  await expect(
    page.getByRole("status").getByText("Salvo", { exact: true })
  ).toBeVisible();
  await openList(page);
  const row = page.getByRole("link", { name: SLIDES });

  /** How far to the side the list ever was while the note left. */
  const farthest = async () => {
    await row.tap();
    // Hidden only once the note has covered it.
    await expect(row).toBeHidden();
    // By its place: a role finds nothing while the row is hidden.
    const hidden = page.locator("[data-item]").filter({ hasText: SLIDES });
    const seen = await hidden.evaluateHandle((node) => {
      const sides: number[] = [];
      const look = () => {
        if (node.checkVisibility({ visibilityProperty: true })) {
          sides.push(node.getBoundingClientRect().left);
        }
        requestAnimationFrame(look);
      };
      look();
      return sides;
    });
    await page.goBack();
    await expect(back(page)).toHaveCount(0);
    await expect.poll(() => seen.evaluate((sides) => sides.at(-1))).toBe(0);
    return seen.evaluate((sides) => Math.min(...sides));
  };

  expect(await farthest()).toBeLessThan(0);
  await page.evaluate(() => {
    Object.defineProperty(PopStateEvent.prototype, "hasUAVisualTransition", {
      get: () => true,
    });
  });
  expect(await farthest()).toBe(0);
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
