import type { Page } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import { asPage, seed } from "./people.ts";

/**
 * Every screen on the smallest phone, with text twice as large. What a person
 * presses has to stay on screen and have a name.
 */
const SMALL = { ...PHONE, viewport: { height: 640, width: 320 } };

const CONTROLS =
  "a[href], button, input, textarea, [role=menuitem], [role=radio]";

/** Controls without a name, or beyond a side that does not scroll to them. */
const outOfReach = (page: Page) =>
  page.evaluate((controls) => {
    const scrolls = (element: Element): boolean => {
      const parent = element.parentElement;
      return (
        parent !== null &&
        ((["auto", "scroll"].includes(getComputedStyle(parent).overflowX) &&
          parent.scrollWidth > parent.clientWidth + 1) ||
          scrolls(parent))
      );
    };
    return Array.from(document.querySelectorAll<HTMLElement>(controls))
      .filter(
        (control) =>
          control.checkVisibility({ visibilityProperty: true }) &&
          !control.closest("[inert], [aria-hidden=true]")
      )
      .flatMap((control) => {
        const { left, right } = control.getBoundingClientRect();
        const [label] = (control as HTMLInputElement).labels ?? [];
        const name =
          control.getAttribute("aria-label") ??
          (label ?? control).textContent.trim();
        return name === "" ||
          ((left < -1 || right > innerWidth + 1) && !scrolls(control))
          ? [`${name || control.outerHTML} ${left}–${right}`]
          : [];
      });
  }, CONTROLS);

test("large text on a small phone leaves every action within reach", async ({
  openBrowser,
  owner,
}) => {
  const phone = await openBrowser(owner, SMALL);
  await phone.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.fontSize = "200%";
    });
  });
  const long = "Planejamento da reforma da casa da praia";
  const id = crypto.randomUUID();
  const made = await phone.request.put(`/api/collections/${id}`, {
    data: { color: "blue", icon: "briefcase", name: long },
    headers: await asPage(phone.request),
  });
  expect(made.ok()).toBe(true);
  await seed(phone, ["Otorrinolaringologista".repeat(8), "uma ideia"], {
    collection: id,
  });
  const page = await phone.newPage();
  const fits = () => expect.poll(() => outOfReach(page)).toEqual([]);

  for (const path of [
    "/",
    "/notes",
    "/archive",
    "/trash",
    "/collections",
    "/labels",
    "/browsers",
    "/allow",
    "/export",
    "/nowhere",
    "/sign-in?error=x",
    "/privacy",
  ]) {
    // biome-ignore lint/performance/noAwaitInLoops: one screen after another.
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
    await fits();
  }

  // What opens over them.
  await page.goto("/collections");
  await page.getByRole("button", { name: `Editar: ${long}` }).tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  await fits();
  await page.goto("/");
  await page.getByRole("button", { name: "Pingo, menu" }).tap();
  await expect(page.getByRole("menu")).toBeVisible();
  await fits();
  await page.getByRole("menuitem", { name: "Apagar conta" }).tap();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await fits();
  await page.keyboard.press("Escape");
  await page.goto("/notes");
  await page.getByRole("link", { name: "uma ideia" }).tap();
  await expect(page.getByRole("article")).toBeVisible();
  await fits();
});
