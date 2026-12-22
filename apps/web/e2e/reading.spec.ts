import type { Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { gridOf, inTheApp } from "./computer.ts";
import { seed } from "./people.ts";

const clipboard = (page: Page) =>
  page.evaluate(() => navigator.clipboard.readText());

/** With all that a careless reader of links, code or HTML would change. */
const TEXT = [
  "Rode `pnpm i`, com  dois espaços:",
  "",
  "```sh",
  "\tpnpm check # tudo",
  "```",
  "Guia: https://exemplo.test/a?b=1&c=<2>. Fim <b>já</b>",
  "javascript:alert(1)",
].join("\n");

test("links and code stand out, and what is copied is the text itself", async ({
  desktop,
}) => {
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  await desktop.route("https://exemplo.test/**", (route) =>
    route.fulfill({ body: "<title>fora</title>", contentType: "text/html" })
  );
  await seed(desktop, [TEXT]);
  const page = await desktop.newPage();
  await page.goto("/");
  await gridOf(page).getByRole("link", { name: "Rode" }).click();
  const reader = page.getByRole("article");
  await expect(reader.locator("code")).toHaveText("`pnpm i`");
  await expect(reader.locator("b, script")).toHaveCount(0);
  const link = reader.getByRole("link", { name: "https://exemplo.test" });
  await expect(link).toHaveText("https://exemplo.test/a?b=1&c=");

  await reader.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("Text copied")).toBeVisible();
  expect(await clipboard(page)).toBe(TEXT);

  // From the middle of the code to the middle of the link, with a mouse.
  const from = await reader.getByText("tudo").boundingBox();
  const to = await link.boundingBox();
  if (!(from && to)) {
    throw new Error("Nothing to select");
  }
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + from.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.press("Control+c");
  const part = await clipboard(page);
  expect(part.length).toBeGreaterThan(20);
  expect(part).toContain("\n```\nGuia: https://");
  expect(TEXT).toContain(part);

  const opening = desktop.waitForEvent("page");
  await link.click({ position: { x: 5, y: 5 } });
  const outside = await opening;
  await expect(outside).toHaveTitle("fora");
  expect(
    await outside.evaluate(() => [window.opener, document.referrer])
  ).toEqual([null, ""]);
});

/** Almost as long as a note may be, in paragraphs of a few minutes each. */
const LONG = Array.from(
  { length: 330 },
  (_, index) =>
    `Parágrafo ${index}. ${"Uma frase ditada sem pressa. ".repeat(50)}`
).join("\n\n");

test("a long note is read, continued at its end and saved whole", async ({
  desktop,
  phone,
}) => {
  await seed(phone, [LONG]);
  await phone.grantPermissions(["clipboard-read", "clipboard-write"]);
  const app = await phone.newPage();
  await app.goto("/notes");
  await app.getByRole("link", { name: "Parágrafo 0." }).tap();
  const reader = app.getByRole("article");
  await expect(reader.getByText("Parágrafo 0.")).toBeVisible();
  await reader.evaluate((node) => {
    const text = node.querySelector("[data-scroller] > div");
    document.getSelection()?.selectAllChildren(text ?? node);
  });
  await app.keyboard.press("Control+c");
  expect((await clipboard(app)) === LONG).toBe(true);

  await app.getByRole("button", { name: "Continuar no fim" }).tap();
  const body = app.getByRole("textbox", { name: "Texto da nota" });
  await expect(body).toBeFocused();
  await app.keyboard.type("E mais isto.");
  await expect(app.getByText("Salvo", { exact: true })).toBeVisible();
  const far = app.getByRole("button", { name: "Ir para o fim" });
  await expect(far).toBeHidden();
  const place = () =>
    body.evaluate((node: HTMLTextAreaElement) => ({
      atEnd: node.selectionStart === node.value.length,
      below: node.scrollHeight - node.scrollTop - node.clientHeight,
    }));
  expect((await place()).below).toBeLessThan(40);

  // Over the limit nothing is cut, and what is left to do is said.
  await body.evaluate((node: HTMLTextAreaElement) => {
    node.setSelectionRange(0, 0);
    node.scrollTop = 0;
  });
  await far.tap();
  await expect(body).toBeFocused();
  expect(await place()).toMatchObject({ atEnd: true });
  await body.evaluate((node: HTMLTextAreaElement) => {
    node.setRangeText("x".repeat(30_000), 0, 0, "start");
    node.dispatchEvent(new Event("input"));
  });
  const alert = app.getByRole("alert");
  await expect(alert).toContainText("e o limite é 500 KB. Nada foi cortado.");
  await app.reload();
  await expect(alert).toBeVisible();
  const whole = `${"x".repeat(30_000)}${LONG}E mais isto.`;
  expect((await body.inputValue()) === whole).toBe(true);

  await body.evaluate((node: HTMLTextAreaElement) => {
    node.setRangeText("", 0, 30_000);
    node.dispatchEvent(new Event("input"));
  });
  await expect(alert).toBeHidden();
  await expect(app.getByText("Salvo", { exact: true })).toBeVisible();
  const other = await desktop.newPage();
  await other.goto("/");
  await inTheApp(other);
  await gridOf(other).getByRole("link", { name: "Parágrafo 0." }).click();
  const text = other.locator("article [data-scroller] > div");
  await expect(text).toContainText("E mais isto.");
  expect((await text.textContent()) === `${LONG}E mais isto.`).toBe(true);
});
