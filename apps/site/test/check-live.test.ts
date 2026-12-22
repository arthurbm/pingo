import { expect, test, vi } from "vitest";
import { problemsOf, untilFine } from "../scripts/check-live.ts";
import worker from "../src/worker.ts";

const CODE = "https://github.com/arthurbm/pingo";

/** What matters of a built page, for a check. */
const page = (tag: string, words: string) =>
  `<!DOCTYPE html><html data-theme="mel" lang="${tag}"><head><title>${words}</title>` +
  `<meta content="${words}" property="og:title">` +
  `<meta content="https://pingonotes.com/_astro/${tag}.png" property="og:image"></head>` +
  `<a data-main-button href="${CODE}" class="button">${words}</a></html>`;

const built = {
  commit: "a1b2c3",
  pages: { en: page("en", "gone"), pt: page("pt-BR", "suma") },
};

const respond = (body: string, status = 200, type = "text/html") =>
  new Response(body, { headers: { "content-type": type }, status });

const fileAt = (pathname: string, { en, pt }: typeof built.pages) => {
  if (pathname.endsWith(".png")) {
    return respond("image", 200, "image/png");
  }
  const isEnglish = pathname.startsWith("/en/");
  return pathname === "/en/" || pathname === "/pt/"
    ? respond(isEnglish ? en : pt)
    : respond(page(isEnglish ? "en" : "pt-BR", "lost"), 404);
};

/** The published files of one build. */
const filesOf = (pages: typeof built.pages) => ({
  fetch: (request: Request) => {
    const { hostname, pathname } = new URL(request.url);
    const response = fileAt(pathname, pages);
    if (hostname === "site-dev.pingonotes.com") {
      response.headers.set("x-robots-tag", "noindex");
    }
    return Promise.resolve(response);
  },
});

type Answer = (request: Request) => Promise<Response> | Response;

/** The internet after a good publication: the real Worker, and the app. */
const internet = (online = built): Answer => {
  const env = {
    ASSETS: filesOf(online.pages),
    VERSION: { tag: online.commit },
  };
  return (request) => {
    const url = new URL(request.url);
    if (url.hostname !== "app.pingonotes.com") {
      return worker.fetch(request, env);
    }
    return url.pathname === "/api/browser"
      ? respond("{}", 401, "application/json")
      : respond(`<html lang="${url.searchParams.get("lang")}">`);
  };
};

const check = (
  answer: Answer,
  deployment: "development" | "production" = "production"
) =>
  problemsOf({ ...built, deployment }, async (address, init) =>
    answer(new Request(address, init))
  );

test("a good publication has no problems", async () => {
  expect(await check(internet())).toEqual([]);
});

test("the trial address has no www, and must stay out of search", async () => {
  expect(await check(internet(), "development")).toEqual([]);
});

/** The same internet with one address answering something else. */
const except =
  (
    isIt: (url: URL, language: string | null) => boolean,
    change: (right: Response) => Promise<Response> | Response
  ): Answer =>
  async (request) => {
    const right = await internet()(request);
    const url = new URL(request.url);
    return isIt(url, request.headers.get("accept-language"))
      ? change(right)
      : right;
  };

const without = (name: string) => (right: Response) => {
  const response = new Response(right.body, right);
  response.headers.delete(name);
  return response;
};

const isRoot = ({ hostname, pathname }: URL) =>
  hostname === "pingonotes.com" && pathname === "/";

test.each<[string, Answer, string]>([
  [
    "an earlier page",
    internet({ ...built, pages: { ...built.pages, en: page("en", "old") } }),
    "/en/ is not the page of this build",
  ],
  [
    "an earlier Worker with the same pages",
    internet({ ...built, commit: "0ld" }),
    "/ in en is from 0ld, not a1b2c3",
  ],
  [
    "the page that the app had at the root",
    except(isRoot, () => respond('<html lang="pt-BR">')),
    "/ in pt-BR is not the page of this build",
  ],
  [
    "a root that forgets the language",
    except(isRoot, () => respond(built.pages.en)),
    "/ in pt-BR is not in pt-BR",
  ],
  [
    "a root that caches would mix up",
    except(isRoot, without("vary")),
    "/ in en does not vary by language",
  ],
  [
    "a page hidden from search engines",
    except(isRoot, (right) => {
      const response = new Response(right.body, right);
      response.headers.set("x-robots-tag", "noindex");
      return response;
    }),
    "/ in en has the wrong rule for search engines",
  ],
  [
    "a lost preview image",
    except(
      ({ pathname }) => pathname.endsWith("pt-BR.png"),
      () => respond("", 404)
    ),
    "The preview image of /pt/ answered 404",
  ],
  [
    "a lost address that answers 200",
    except(
      ({ pathname }) => pathname === "/nobody-wrote-this",
      () => respond(built.pages.pt)
    ),
    "A lost address in pt-BR answered 200 in pt-BR",
  ],
  [
    "terms that lose the language",
    except(
      ({ hostname, pathname }) =>
        hostname === "pingonotes.com" && pathname === "/terms",
      () => Response.redirect("https://app.pingonotes.com/terms", 302)
    ),
    "/terms?lang=en does not lead to the app",
  ],
  [
    "a www without a certificate yet",
    except(
      ({ hostname }) => hostname === "www.pingonotes.com",
      () => {
        throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
      }
    ),
    "www.pingonotes.com could not be reached (ENOTFOUND)",
  ],
  [
    "an app that is down",
    except(
      ({ pathname }) => pathname === "/api/browser",
      () => respond("", 500)
    ),
    "The app answered 500 instead of 401",
  ],
])("%s is a problem", async (_, answer, problem) => {
  expect(await check(answer)).toContain(problem);
});

test("a site out of reach is one problem, not one for each page", async () => {
  const answer = except(isRoot, () => {
    throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
  });
  expect(await check(answer)).toEqual([
    "pingonotes.com could not be reached (ECONNRESET)",
  ]);
});

test("a button for the other setting is a problem, even in this build", async () => {
  const pages = {
    ...built.pages,
    pt: built.pages.pt.replace(CODE, "https://app.pingonotes.com"),
  };
  const problems = await problemsOf(
    { commit: built.commit, deployment: "production", pages },
    async (address, init) =>
      internet({ ...built, pages })(new Request(address, init))
  );
  expect(problems).toEqual([`The button of /pt/ does not lead to ${CODE}`]);
});

test("a new version may take a moment to be everywhere", async () => {
  vi.useFakeTimers();
  let left = 3;
  const result = untilFine(() => {
    left -= 1;
    return Promise.resolve(left > 0 ? ["not yet"] : []);
  });
  await vi.runAllTimersAsync();
  expect(await result).toEqual([]);
  vi.useRealTimers();
});

test("it gives up after a minute and says what is wrong", async () => {
  vi.useFakeTimers();
  const start = Date.now();
  const result = untilFine(() => Promise.resolve(["still wrong"]));
  await vi.runAllTimersAsync();
  expect(await result).toEqual(["still wrong"]);
  expect(Date.now() - start).toBe(60_000);
  vi.useRealTimers();
});
