import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const PHONE = { height: 844, width: 390 };
const DESKTOP = { height: 900, width: 1440 };

/** What a page breaks, as short lines, so that a failure can be read. */
const problems = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return violations.flatMap(({ id, nodes }) =>
    nodes.map(({ any, target }) => `${id} ${target} ${any[0]?.message ?? ""}`)
  );
};

for (const address of ["/pt/", "/en/", "/pt/nada"]) {
  for (const [name, viewport] of Object.entries({
    desktop: DESKTOP,
    phone: PHONE,
  })) {
    test(`${address} has no accessibility problem on a ${name}`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      await page.goto(address);
      expect(await problems(page)).toEqual([]);
      await context.close();
    });
  }
}

/** Text that leaves the screen or a box that cuts it. */
const cutText = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const readable = document.querySelectorAll<HTMLElement>(
      "h1, h2, h3, p:not(.word), li:not(.slips li), dt, dd, pre, a, label"
    );
    return [...readable]
      .filter((node) => !node.closest('[aria-hidden="true"], .sr-only, .skip'))
      .filter((node) => {
        // Where the letters are, and not the box, which may be wider.
        const letters = document.createRange();
        letters.selectNodeContents(node);
        const isOut = [...letters.getClientRects()].some(
          (box) => box.width > 0 && (box.left < -1 || box.right > width + 1)
        );
        const isCut =
          getComputedStyle(node).overflowX !== "visible" &&
          node.scrollWidth > node.clientWidth + 1;
        return isOut || isCut;
      })
      .map(
        (node) => `${node.tagName} ${node.textContent?.trim().slice(0, 40)}`
      );
  });

for (const address of ["/pt/", "/en/"]) {
  for (const [name, size, font] of [
    ["the narrowest phone", { height: 568, width: 320 }, 16],
    ["a phone with text twice the size", PHONE, 32],
    ["a phone on its side", { height: 390, width: 844 }, 16],
    ["a computer with text twice the size", DESKTOP, 32],
    ["a very wide screen", { height: 1080, width: 2560 }, 16],
  ] as const) {
    test(`${address} fits ${name}`, async ({ page }) => {
      await page.setViewportSize(size);
      const session = await page.context().newCDPSession(page);
      await session.send("Page.setFontSizes", {
        fontSizes: { fixed: font, standard: font },
      });
      await page.goto(address);
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBe(size.width);
      expect(await cutText(page)).toEqual([]);
    });
  }
}

test("a keyboard reaches everything, in reading order @path", async ({
  browserName,
  page,
}) => {
  await page.goto("/pt/");
  // The one who moves only comes after the text.
  await expect(page.locator("[data-stage] canvas")).toBeVisible();
  // Safari only stops at links with Option, unless the reader asks for them.
  const key = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const seen: string[] = [];
  const next = async () => {
    await page.keyboard.press(key);
    return page.evaluate(() => {
      const node = document.activeElement;
      const box = node?.getBoundingClientRect();
      const name =
        node?.getAttribute("aria-label") ??
        (node as HTMLInputElement | null)?.labels?.[0]?.textContent ??
        // biome-ignore lint/performance/useDomNodeTextContent: only what is seen.
        (node as HTMLElement | null)?.innerText;
      return box && box.width > 0 ? (name?.trim() ?? "") : "nothing";
    });
  };
  for (let step = 0; step < 19; step += 1) {
    // biome-ignore lint/performance/noAwaitInLoops: one key after the other.
    seen.push(await next());
  }
  expect(seen).toEqual([
    "Ir para o texto",
    "Pingo",
    "English",
    "Parar o movimento",
    "Mudar a cor do Pingo",
    "Abrir o Pingo",
    "Sua ideia",
    "Levar para o computador",
    "No trabalho",
    "Como o Pingo cuida dos seus dados",
    "Arthur",
    "Por que Durable Objects",
    "Por que a busca roda na página",
    "Abrir o Pingo",
    "Código aberto",
    "Privacidade",
    "Termos",
    "English",
    "Parar o movimento",
  ]);
});
