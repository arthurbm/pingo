import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { backToNotes, inTheApp, openSettings } from "./computer.ts";
import { atRest } from "./sheet.ts";

/** What the page looks like at one moment. */
interface Look {
  readonly background: string;
  readonly bar: string | null | undefined;
  readonly drop: string | undefined;
  readonly theme: string | undefined;
}

/**
 * Notes the look of every page as it gets a body, which is before anything can
 * be drawn, and what its content security policy refused.
 */
const watchFirstPaint = (browser: BrowserContext) =>
  browser.addInitScript(() => {
    const seen = window as unknown as { look?: Look; refused: string[] };
    seen.refused = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      seen.refused.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
    new MutationObserver((_, observer) => {
      if (document.body) {
        observer.disconnect();
        const page = document.documentElement;
        seen.look = {
          background: getComputedStyle(page).backgroundColor,
          bar: document
            .querySelector("meta[name=theme-color]")
            ?.getAttribute("content"),
          drop: page.dataset.drop,
          theme: page.dataset.theme,
        };
      }
    }).observe(document, { childList: true, subtree: true });
  });
const firstPaint = (page: Page) =>
  page.evaluate(() => {
    const { look, refused } = window as unknown as {
      look: Look;
      refused: string[];
    };
    return { ...look, refused };
  });

const GRAFITE_MINT = {
  background: "rgb(22, 23, 25)",
  bar: "#161719",
  drop: "mint",
  refused: [],
  theme: "grafite",
};

test("the look chosen in the menu is there before the page is drawn, also offline", async ({
  phone,
}) => {
  await watchFirstPaint(phone);
  const app = await phone.newPage();
  await app.goto("/");
  await app.evaluate(() => navigator.serviceWorker.ready);
  await inTheApp(app);
  expect(await firstPaint(app)).toMatchObject({ bar: "#231c19", theme: "mel" });

  await openSettings(app);
  await app.getByRole("button", { name: "Aparência" }).tap();
  const sheet = await atRest(app.getByRole("dialog", { name: "Aparência" }));
  await expect(sheet.getByRole("radio", { name: "Laranja" })).toBeChecked();
  await sheet.getByRole("radio", { name: "Grafite" }).tap();
  // Grafite starts with its own drop, and both change at once.
  await expect(sheet.getByRole("radio", { name: "Creme" })).toBeChecked();
  await sheet.getByRole("radio", { name: "Menta" }).tap();
  await expect(app.locator("html")).toHaveAttribute("data-drop", "mint");
  await expect(app.locator("meta[name=theme-color]")).toHaveAttribute(
    "content",
    "#161719"
  );
  await expect(app.locator("link[rel=manifest]")).toHaveAttribute(
    "href",
    "/manifest-grafite.webmanifest"
  );
  await sheet.getByRole("button", { name: "Concluir" }).tap();
  await expect(sheet).toBeHidden();
  await expect(app.getByRole("button", { name: "Aparência" })).toBeFocused();
  await backToNotes(app);

  await phone.setOffline(true);
  await app.reload();
  await inTheApp(app);
  expect(await firstPaint(app)).toEqual(GRAFITE_MINT);
});

test("the sign-in screens keep the look of this browser", async ({
  phoneWithoutOwner,
}) => {
  await watchFirstPaint(phoneWithoutOwner);
  await phoneWithoutOwner.addInitScript(() =>
    localStorage.setItem(
      "pingo-appearance",
      '{"theme":"grafite","drops":{"grafite":"mint"}}'
    )
  );
  const page = await phoneWithoutOwner.newPage();
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Entrar com o Google" })
  ).toBeVisible();
  expect(await firstPaint(page)).toEqual(GRAFITE_MINT);
});
