import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { gridOf, startNote } from "./computer.ts";
import { seed } from "./people.ts";

const NOTE_ADDRESS = /\/notes\/[\w-]+$/u;
const LONG = "um texto que ocupa várias linhas do cartão ".repeat(9).trim();

/** One-liners and long texts, the last one newest. */
const mixed = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    index % 3 === 0 ? `nota ${index}. ${LONG}` : `nota ${index}`
  );

const cards = (page: Page) => gridOf(page).getByRole("listitem");
const cardOf = (page: Page, note: number) =>
  gridOf(page).getByRole("link", { name: new RegExp(`^nota ${note}\\b`, "u") });
const reading = (page: Page) => page.getByRole("article");
const topOf = (card: Locator) =>
  card.evaluate((node) => node.getBoundingClientRect().top);
const clipboard = (page: Page) =>
  page.evaluate(() => navigator.clipboard.readText());

/** Whether going by the lines from the left meets the cards as the page has them. */
const inOrder = (page: Page) =>
  cards(page).evaluateAll((nodes) => {
    const boxes = nodes.map((node) => node.getBoundingClientRect());
    return boxes.every((box, index) => {
      const next = boxes[index + 1];
      return (
        !next ||
        Math.round(next.top) > Math.round(box.top) ||
        (Math.round(next.top) === Math.round(box.top) && next.left > box.left)
      );
    });
  });

test("a computer opens on the grid, where the keyboard finds, reads and copies", async ({
  desktop,
}) => {
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed(desktop, mixed(70));
  const page = await desktop.newPage();
  await page.goto("/");

  await expect(cardOf(page, 69)).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  expect(await inOrder(page)).toBe(true);

  await cardOf(page, 69).focus();
  await page.keyboard.press("ArrowRight");
  await expect(cardOf(page, 68)).toBeFocused();
  await page.keyboard.press("Control+c");
  await expect(page.getByText("Text copied")).toBeVisible();
  expect(await clipboard(page)).toBe("nota 68");

  // Far below, where no card was drawn yet.
  await page.keyboard.press("End");
  await expect(cardOf(page, 0)).toBeFocused();
  await expect(cardOf(page, 0)).toBeInViewport();
  for (const key of ["ArrowUp", "ArrowUp", "ArrowUp", "ArrowDown"]) {
    // biome-ignore lint/performance/noAwaitInLoops: one key after another.
    await page.keyboard.press(key);
  }
  const card = page.locator("[data-card]:focus");
  await expect(card).toBeInViewport();
  const name = (await card.getAttribute("aria-label")) ?? "";
  const top = await topOf(card);

  await page.keyboard.press("Enter");
  await expect(reading(page)).toContainText(name.slice(0, 8));
  await expect(page).toHaveURL(NOTE_ADDRESS);
  await expect(page.locator("[data-scroller]")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(reading(page)).toHaveCount(0);
  await expect(card).toHaveAttribute("aria-label", name);
  expect(await topOf(card)).toBe(top);

  // Each card's actions are the next stops, and need no opening.
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Archive" }).and(page.locator(":focus"))
  ).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(
    page
      .getByRole("button", { name: "More actions" })
      .and(page.locator(":focus"))
  ).toHaveCount(1);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect.poll(() => clipboard(page)).toContain(name.slice(0, 8));
  await expect(reading(page)).toHaveCount(0);
});

test("a new note opens over the grid, and is its first card once closed", async ({
  desktop,
}) => {
  await seed(desktop, mixed(70));
  const page = await desktop.newPage();
  await page.goto("/");
  await cardOf(page, 60).focus();

  // What follows the shortcut at once is for the new note.
  await page.keyboard.press("Control+Enter");
  const body = page.getByRole("textbox", { name: "Note text" });
  await expect(body).toBeFocused();
  await page.keyboard.type("escrita aqui");
  // Escape never leaves an editor, and closing it waits for nothing.
  await page.keyboard.press("Escape");
  await expect(body).toHaveValue("escrita aqui");
  await page.getByRole("link", { name: "Done" }).click();
  await expect(body).toHaveCount(0);
  const card = gridOf(page).getByRole("link", { name: "escrita aqui" });
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
  await expect(cards(page).first()).toContainText("escrita aqui");

  // One left empty leaves nothing, and gives the cursor back.
  await startNote(page);
  await page.getByRole("link", { name: "Done" }).click();
  await expect(card).toBeFocused();
  await expect(page.getByText("71 notes")).toBeVisible();
});

test("a note that arrives waits while someone reads", async ({ desktop }) => {
  await seed(desktop, mixed(8));
  const page = await desktop.newPage();
  await page.goto("/");
  await cardOf(page, 3).click();
  await expect(reading(page)).toContainText("nota 3");
  const before = await cards(page).allTextContents();

  await seed(desktop, ["recém-chegada"]);
  await expect(page.getByText("9 notes")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(cardOf(page, 3)).toBeFocused();
  expect(await cards(page).allTextContents()).toEqual(before);

  await page.getByRole("button", { name: "1 new note" }).click();
  await expect(cards(page).first()).toContainText("recém-chegada");
  await expect(cards(page)).toHaveCount(9);
});

test("a narrow window with large text still has the grid and its actions", async ({
  desktop,
}) => {
  await seed(desktop, mixed(12));
  const page = await desktop.newPage();
  await page.setViewportSize({ height: 700, width: 420 });
  await page.goto("/");
  await page.addStyleTag({ content: "html { font-size: 200% }" });

  await expect(cardOf(page, 11)).toBeInViewport();
  await expect(
    cards(page).first().getByRole("button", { name: "Copy text" })
  ).toBeInViewport();
  expect(await inOrder(page)).toBe(true);
  expect(
    await page.evaluate(() => {
      const { clientWidth, scrollWidth } = document.documentElement;
      const grid = document.querySelector("[data-grid]");
      return [
        scrollWidth - clientWidth,
        (grid?.scrollWidth ?? 0) - (grid?.clientWidth ?? 0),
      ];
    })
  ).toEqual([0, 0]);

  await cardOf(page, 11).click();
  await expect(
    reading(page).getByRole("button", { name: "Copy text" })
  ).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(cardOf(page, 11)).toBeFocused();
});

test("letting a work computer in opens over the grid, and Escape closes it", async ({
  desktop,
}) => {
  const page = await desktop.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Pingo, menu" }).click();
  await page.getByRole("menuitem", { name: "Let a work computer in" }).click();
  const panel = page.getByRole("region", { name: "Let a work computer in" });
  await expect(panel.getByRole("textbox").first()).toBeFocused();
  await expect(gridOf(page)).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL("/notes");
});

test("a phone turned on its side keeps open what it was writing", async ({
  phone,
}) => {
  const page = await phone.newPage();
  // A busy phone tells only later that the caret moved.
  await page.addInitScript(() => {
    addEventListener("selectionchange", (event) => event.stopPropagation(), {
      capture: true,
    });
  });
  await page.goto("/");
  const body = page.getByRole("textbox", { name: "Texto da nota" });
  await expect(body).toBeFocused();
  await page.keyboard.type("metade");
  const { height, width } = page.viewportSize() ?? { height: 0, width: 0 };
  await page.setViewportSize({ height: width, width: height });
  await expect(gridOf(page)).toBeAttached();
  await expect(body).toBeFocused();
  await page.keyboard.type(" e o resto");
  await expect(body).toHaveValue("metade e o resto");
  // Turned back, it is the opening editor again, with the way to everything.
  await page.setViewportSize({ height, width });
  await expect(page.getByRole("button", { name: "Pingo, menu" })).toBeVisible();
  await expect(body).toHaveValue("metade e o resto");
});
