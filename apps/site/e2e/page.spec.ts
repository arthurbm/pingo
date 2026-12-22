import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { openURL } from "../playwright.config.ts";

/** The word of the work scene when seen from the person's own devices. */
const OTHER_VIEW = / (?:visible|visível)/u;

const SITE = "https://pingonotes.com";

/** What each language calls things. Written here, not read from the page. */
const languages = {
  en: {
    account: {
      closed: "It's on its way, in time for the opening.",
      open: "the account you already have, and nothing to memorize.",
    },
    button: "See the code",
    carry: "Take it to the computer",
    field: "Your idea",
    first: "The idea shows up mid-walk.",
    lost: "This page got away before anyone wrote it down.",
    open: "Open Pingo",
    other: "Português",
    tag: "en",
    title: "Pingo: write it down before it's gone",
    words: "idea offline this this pile invisible ditched insist pingo write",
  },
  pt: {
    account: {
      closed: "Está a caminho e chega antes da abertura.",
      open: "a conta que você já tem, sem nada para decorar.",
    },
    button: "Ver o código",
    carry: "Levar para o computador",
    field: "Sua ideia",
    first: "A ideia chega no meio da caminhada.",
    lost: "Esta página sumiu antes que alguém anotasse.",
    open: "Abrir o Pingo",
    other: "English",
    tag: "pt-BR",
    title: "Pingo: anote antes que a ideia suma",
    words: "ideia desligado daqui ali pilha invisível caiu insistir pingo vai",
  },
} as const;

const both = Object.entries(languages) as [
  keyof typeof languages,
  (typeof languages)["en" | "pt"],
][];

const attribute = (page: Page, selector: string, name = "content") =>
  page.locator(selector).getAttribute(name);

for (const [folder, text] of both) {
  test(`${folder}: the head tells chats and search engines what it is`, async ({
    page,
    request,
  }) => {
    await page.goto(`/${folder}/`);
    await expect(page).toHaveTitle(text.title);
    expect(await attribute(page, "html", "lang")).toBe(text.tag);
    const address = `${SITE}/${folder}/`;
    expect(await attribute(page, 'link[rel="canonical"]', "href")).toBe(
      address
    );
    expect(await attribute(page, 'meta[property="og:url"]')).toBe(address);
    expect(await attribute(page, 'meta[name="description"]')).toBeTruthy();
    const alternates = await page
      .locator('link[rel="alternate"]')
      .evaluateAll((links) =>
        (links as HTMLLinkElement[]).map(({ href, hreflang }) => [
          hreflang,
          href,
        ])
      );
    expect(alternates).toEqual([
      ["pt-BR", `${SITE}/pt/`],
      ["en", `${SITE}/en/`],
      ["x-default", `${SITE}/`],
    ]);
    // The image exists, and has the size that chats expect.
    const image = await attribute(page, 'meta[property="og:image"]');
    const answer = await request.get(new URL(image ?? "").pathname);
    expect(answer.headers()["content-type"]).toBe("image/png");
    const file = await answer.body();
    expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(file.length).toBeGreaterThan(20_000);
  });

  test(`${folder}: the whole story is there without a script`, async ({
    browser,
  }) => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto(`/${folder}/`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      text.first
    );
    const words = await page
      .locator(".word:visible > .sr-only")
      .allTextContents();
    expect(words.join(" ").replace(OTHER_VIEW, "")).toBe(text.words);
    // Pingo is in every scene, and what needs a script does not offer itself.
    const scenes = page.locator("[data-scene]");
    await expect(scenes).toHaveCount(9);
    for (const scene of await scenes.all()) {
      // biome-ignore lint/performance/noAwaitInLoops: one scene at a time.
      await expect(scene.locator("[data-pingo]:visible")).toHaveCount(1);
    }
    await expect(page.getByRole("button", { name: text.carry })).toBeHidden();
    await expect(page.locator("[data-arrived]")).toHaveText(
      await page.getByLabel(text.field).inputValue()
    );
    await page.close();
  });

  test(`${folder}: the button and the way in are honest`, async ({ page }) => {
    await page.goto(`/${folder}/`);
    await expect(page.getByText(text.account.closed)).toBeVisible();
    await expect(page.getByText(text.account.open)).toHaveCount(0);
    const button = page.locator("[data-main-button]");
    await expect(button).toHaveText([text.button, text.button]);
    for (const link of await button.all()) {
      // biome-ignore lint/performance/noAwaitInLoops: there are two.
      await expect(link).toHaveAttribute(
        "href",
        "https://github.com/arthurbm/pingo"
      );
    }
    await page.goto(`${openURL}/${folder}/`);
    await expect(page.getByText(text.account.open)).toBeVisible();
    await expect(page.getByText(text.account.closed)).toHaveCount(0);
    await expect(button).toHaveText([text.open, text.open]);
    for (const link of await button.all()) {
      // biome-ignore lint/performance/noAwaitInLoops: there are two.
      await expect(link).toHaveAttribute("href", "https://app.pingonotes.com");
    }
  });
}

test.describe("a visitor whose browser is in English", () => {
  test.use({ locale: "en-US" });

  test("starts in English, and the switch wins from then on @path", async ({
    page,
  }) => {
    const html = page.locator("html");
    await page.goto("/");
    await expect(html).toHaveAttribute("lang", "en");
    await page.getByRole("link", { name: "Português" }).first().click();
    await expect(page).toHaveURL("/pt/");
    await expect(html).toHaveAttribute("lang", "pt-BR");

    // Coming back to the root keeps the choice. An address says what it is.
    await page.goto("/");
    await expect(page).toHaveURL("/pt/");
    await page.goto("/en/");
    await expect(html).toHaveAttribute("lang", "en");
    expect(await page.context().cookies()).toEqual([]);
  });
});

test.describe("a visitor whose browser is in Portuguese", () => {
  test.use({ locale: "pt-BR" });

  test("sends an idea to the computer, and it goes nowhere else @path", async ({
    page,
  }) => {
    const origins = new Set<string>();
    let asked = 0;
    page.on("request", (request) => {
      asked += 1;
      origins.add(new URL(request.url()).origin);
    });
    await page.goto("/", { waitUntil: "networkidle" });
    expect([...origins]).toEqual([new URL(page.url()).origin]);
    // What moves comes later, and his face is the last thing the page asks for.
    await expect(
      page.getByLabel("Cutucar o Pingo").locator("canvas")
    ).toBeAttached();
    asked = 0;

    const idea = "  comprar  FITA\n\n\t- azul, *não* a “verde” 🐟\n<b>oi</b> ";
    const field = page.getByLabel("Sua ideia");
    await field.focus();
    await field.fill(idea);
    await field.press("Tab");
    await page.keyboard.press("Enter");
    const arrived = page.locator("[data-arrived]");
    expect(await arrived.evaluate((node) => node.textContent)).toBe(idea);

    // An empty page has nothing to take, so the last one stays.
    await field.fill(" \n ");
    await page.getByRole("button", { name: "Levar para o computador" }).click();
    expect(await arrived.evaluate((node) => node.textContent)).toBe(idea);

    expect(asked).toBe(0);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe("{}");
  });

  test("sees from work only what was allowed @path", async ({ page }) => {
    await page.goto("/pt/");
    const scene = page.locator('[data-scene="work"]');
    const secret = scene.getByText("ligar pra tia Lu");
    const allowed = scene.getByText("pauta da reunião de quinta");
    await expect(allowed).toBeVisible();
    await expect(secret).toBeHidden();

    await scene.getByRole("radio", { name: "No trabalho" }).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(
      scene.getByRole("radio", { name: "Nos seus aparelhos" })
    ).toBeChecked();
    await expect(secret).toBeVisible();
    await expect(allowed).toBeVisible();
  });
});

test("a lost address gets a friendly page in its language", async ({
  page,
}) => {
  const answer = await page.goto("/en/nothing/here");
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading")).toHaveText(languages.en.lost);
  await page.getByRole("link", { name: "Back to the start" }).click();
  await expect(page).toHaveURL("/en/");
});

test("Google's consent screen still finds the privacy page", async ({
  request,
}) => {
  const answer = await request.get("/privacy?lang=pt-BR", { maxRedirects: 0 });
  expect(answer.status()).toBe(302);
  expect(answer.headers().location).toBe(
    "https://app.pingonotes.com/privacy?lang=pt-BR"
  );
});

test("nobody can frame the page, and a new release shows at once", async ({
  request,
}) => {
  const headers = (await request.get("/pt/")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors");
  expect(headers["cache-control"]).toContain("must-revalidate");
});
