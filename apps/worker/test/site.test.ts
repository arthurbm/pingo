import { exports } from "cloudflare:workers";
import { expect, test } from "vitest";
import { ORIGIN } from "./client.ts";

const SITE = "https://site.test";
/** The color behind the page, from `@pingo/theme`. */
const BACKGROUND = /--bg: (?<background>#[\da-f]+);/u;
/** What Pingo no longer has. */
const GONE = /invit|convi[dt]|\bPIN\b|recovery code|código de recuperação/iu;

const open = (url: string, language = "en") =>
  exports.default.fetch(
    new Request(url, {
      headers: { "accept-language": language },
      redirect: "manual",
    })
  );

test("the public site describes Pingo and links its privacy and terms", async () => {
  const home = await open(`${SITE}/`);
  const page = await home.text();

  expect(home.status).toBe(200);
  expect(home.headers.get("content-type")).toBe("text/html; charset=utf-8");
  expect(page).toContain('<html data-theme="mel" lang="en">');
  // The bar of the browser cannot read a variable.
  const { background = "none" } = BACKGROUND.exec(page)?.groups ?? {};
  expect(page).toContain(`<meta name="theme-color" content="${background}">`);
  expect(page).toContain("inbox for thoughts, prompts and snippets");
  expect(page).toContain('href="/privacy"');
  expect(page).toContain('href="/terms"');
  expect(page).toContain(`href="${ORIGIN}"`);
});

test("the privacy page says what the operator can read, in both languages", async () => {
  const english = await (await open(`${SITE}/privacy`)).text();
  expect(english).toContain("not end to end");
  expect(english).toContain("operator can technically read");
  expect(english).toContain("up to 30 days");

  const portuguese = await (
    await open(`${SITE}/privacy`, "pt-BR,pt;q=0.9,en;q=0.8")
  ).text();
  expect(portuguese).toContain('lang="pt-BR"');
  expect(portuguese).toContain("não de ponta a ponta");
  expect(portuguese).toContain("consegue tecnicamente ler");
  expect(portuguese).toContain("até 30 dias");

  const chosen = await open(`${SITE}/privacy?lang=en`, "pt-BR");
  expect(await chosen.text()).toContain("not end to end");
});

test("both say what the product does today, with an address for each language", async () => {
  const read = async (path: string) => {
    const page = await open(`${ORIGIN}${path}`);
    return await page.text();
  };
  const pages = await Promise.all(
    ["en", "pt-BR"].map(async (language) => ({
      language,
      privacy: await read(`/privacy?lang=${language}`),
      terms: await read(`/terms?lang=${language}`),
    }))
  );

  for (const { language, privacy, terms } of pages) {
    expect(`${privacy} ${terms}`).not.toMatch(GONE);
    expect(privacy).toContain(`lang="${language}"`);
    // The language stays with whoever reads on.
    expect(privacy).toContain(`href="/terms?lang=${language}"`);
  }
  expect(pages[0]?.privacy).toContain("choose “Delete account”");
  expect(pages[1]?.privacy).toContain("escolha “Apagar conta”");
  expect(pages[0]?.privacy).toContain("stays in Trash for 30 days");
  expect(pages[1]?.privacy).toContain("fica 30 dias na Lixeira");
  expect(pages[0]?.privacy).toContain("Label that the note had stays");
  expect(pages[1]?.privacy).toContain("etiqueta que a nota tinha continua");
  // The operator can, for up to 30 days, as the next section says.
  expect(pages[0]?.privacy).toContain("you cannot bring them back");
  expect(pages[1]?.privacy).toContain("você não consegue trazer isso de volta");
  expect(pages[1]?.terms).toContain("Qualquer pessoa com uma conta Google");
});

test("the app serves the same privacy and terms before anyone signs in", async () => {
  for (const path of ["/privacy", "/terms"]) {
    // biome-ignore lint/performance/noAwaitInLoops: one page at a time.
    const page = await open(`${ORIGIN}${path}`);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'"
    );
  }
});

test("the public site has neither the app nor its API", async () => {
  for (const path of [
    "/notes",
    "/sign-in",
    "/api/browser",
    "/api/live",
    "/api/auth/get-session",
  ]) {
    // biome-ignore lint/performance/noAwaitInLoops: one page at a time.
    expect((await open(`${SITE}${path}`)).status, path).toBe(404);
  }
});

test("a plain HTTP request is sent to HTTPS on both hosts", async () => {
  for (const host of ["pingo.test", "site.test"]) {
    // biome-ignore lint/performance/noAwaitInLoops: one page at a time.
    const answer = await open(`http://${host}/privacy?lang=en`);
    expect(answer.status).toBe(308);
    expect(answer.headers.get("location")).toBe(
      `https://${host}/privacy?lang=en`
    );
  }
});

test("the app and its API say which commit is online", async () => {
  for (const path of ["/privacy", "/api/browser", "/api/auth/get-session"]) {
    // biome-ignore lint/performance/noAwaitInLoops: one page at a time.
    const answer = await open(`${ORIGIN}${path}`);
    expect(answer.headers.get("x-pingo-commit"), path).toBe("a1b2c3");
  }
});
