import { expect, test } from "vitest";
import worker from "../src/worker.ts";

const SITE = "https://pingonotes.com";

/** The published files: a page per language, and what machines ask for. */
const forMachines = ["/pingo-192.png", "/pingo-touch-180.png", "/sitemap.xml"];
const files = {
  fetch: (request: Request) => {
    const { pathname } = new URL(request.url);
    const isPage = ["/pt/", "/en/", ...forMachines].includes(pathname);
    return Promise.resolve(
      new Response(isPage ? pathname : `lost in ${pathname}`, {
        headers: { etag: `"${pathname}"` },
        status: isPage ? 200 : 404,
      })
    );
  },
};

const visit = (address: string, languages?: string) =>
  worker.fetch(
    new Request(new URL(address, SITE), {
      headers: languages === undefined ? {} : { "accept-language": languages },
    }),
    { ASSETS: files, VERSION: { tag: "a1b2c3" } }
  );

test.each([
  ["a Brazilian browser", "pt-BR,pt;q=0.9,en-US;q=0.8", "/pt/", "pt-BR"],
  ["a browser from Portugal", "pt-PT", "/pt/", "pt-BR"],
  [
    "an English browser that also reads Portuguese",
    "en-US,en,pt",
    "/en/",
    "en",
  ],
  ["a browser in a language Pingo lacks", "fr-CA,fr;q=0.9", "/en/", "en"],
  ["a language that only starts like Portuguese", "ptx", "/en/", "en"],
  ["a chat that builds a preview", undefined, "/pt/", "pt-BR"],
  ["a client with no preference", "*", "/pt/", "pt-BR"],
])("the root answers %s in its language", async (_, header, page, language) => {
  const response = await visit("/", header);
  expect(response.status).toBe(200);
  expect(await response.text()).toBe(page);
  expect(response.headers.get("content-language")).toBe(language);
  expect(response.headers.get("vary")).toBe("Accept-Language");
  expect(response.headers.get("etag")).toBe(`"${page}"`);
});

test.each(forMachines)("%s is in no language", async (file) => {
  const response = await visit(file, "en");
  expect(response.status).toBe(200);
  expect(await response.text()).toBe(file);
});

test("a page asked for by its address ignores the browser's language", async () => {
  const response = await visit("/en/", "pt-BR");
  expect(await response.text()).toBe("/en/");
});

test.each([
  ["/privacy", "https://app.pingonotes.com/privacy"],
  ["/terms", "https://app.pingonotes.com/terms"],
  ["/terms/", "https://app.pingonotes.com/terms"],
  ["/privacy?lang=pt-BR", "https://app.pingonotes.com/privacy?lang=pt-BR"],
  ["/terms?lang=en", "https://app.pingonotes.com/terms?lang=en"],
])("%s leads to the same page in the app", async (address, target) => {
  const response = await visit(address, "pt-BR");
  expect(response.status).toBe(302);
  expect(response.headers.get("location")).toBe(target);
});

test.each([
  ["/nada", "pt-BR", "lost in /pt/nada"],
  ["/nothing", "en", "lost in /en/nothing"],
  ["/en/nothing", "pt-BR", "lost in /en/nothing"],
])("%s is lost in the right language", async (address, header, text) => {
  const response = await visit(address, header);
  expect(response.status).toBe(404);
  expect(await response.text()).toBe(text);
});

test("www leads to the same address without it", async () => {
  const response = await visit("https://www.pingonotes.com/en/?a=1", "en");
  expect(response.status).toBe(301);
  expect(response.headers.get("location")).toBe(`${SITE}/en/?a=1`);
});

test("the root says which commit is online", async () => {
  const response = await visit("/");
  expect(response.headers.get("x-pingo-commit")).toBe("a1b2c3");
});
