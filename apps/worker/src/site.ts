import { env } from "cloudflare:workers";
import font from "../../web/src/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2?url";
import { siteText } from "./site-text.ts";

const SOURCE_CODE = "https://github.com/arthurbm/pingo";
const PORTUGUESE = /^pt\b/iu;
const SUPPORTED = /^(?:pt|en)\b/iu;

/** Colors from the Mel theme and the face at rest, both from the web app. */
const STYLE = `
@font-face{font-family:"Atkinson Hyperlegible Next";font-weight:200 800;font-display:swap;src:url("${font}") format("woff2-variations")}
*{box-sizing:border-box}
body{margin:0;background:#231c19;color:#f4e6d9;font:1rem/1.6 "Atkinson Hyperlegible Next",system-ui,sans-serif}
.page{max-width:38rem;margin:0 auto;padding:3rem 1.5rem 2.5rem}
svg{display:block;width:72px;height:72px;margin:0 0 .75rem -.5rem}
h1{margin:0;color:#fff4e6;font-size:2rem;line-height:1.2;letter-spacing:-.02em}
h2{margin:2.25rem 0 .375rem;color:#fff4e6;font-size:1.125rem;line-height:1.4}
p{margin:0 0 .75rem;text-wrap:pretty}
.lead{margin-top:.5rem;color:#bfaaa0}
.home .lead{font-size:1.1875rem;line-height:1.5}
a{color:#ffb27d;text-underline-offset:.2em}
:focus-visible{outline:2px solid #ffb27d;outline-offset:3px;border-radius:4px}
.open{display:inline-flex;align-items:center;min-height:48px;margin-top:1.25rem;padding:0 1.5rem;border-radius:12px;background:#ff9857;color:#1b1715;font-weight:650;text-decoration:none}
footer{display:flex;flex-wrap:wrap;gap:0 1.5rem;margin-top:3rem;padding-top:.75rem;border-top:1px solid #483932;font-size:.9375rem}
footer a{display:inline-flex;align-items:center;min-height:44px;color:#bfaaa0}
`;

const FACE = `<svg aria-hidden="true" viewBox="6 3 88 92"><defs><linearGradient id="drop" x1="0" x2="0" y1=".14" y2="1"><stop offset="0" stop-color="#ffae57"/><stop offset=".72" stop-color="#ff8b40"/><stop offset="1" stop-color="#f36b2c"/></linearGradient></defs><path d="M54 8C56 24 89 32 89 57C89 79 72 92 50 92C27 92 11 78 11 57C11 35 34 25 48 9C50 7 52 7 54 8Z" fill="url(#drop)"/><path d="M24 43Q26 39 31 35" fill="none" stroke="#ffcf8e" stroke-linecap="round" stroke-width="3.6"/><g transform="translate(49.13 52.25)"><g fill="#ed5b30"><ellipse cx="-20.5" cy="8.5" rx="5.2" ry="2.55"/><ellipse cx="20.5" cy="8.5" rx="5.2" ry="2.55"/></g><path d="M-13-4.2V2.4M13-4.2V2.4" stroke="#49200f" stroke-linecap="round" stroke-width="7.6"/><g fill="#ffe7ba"><circle cx="-13.55" cy="-3.85" r="1.7"/><circle cx="12.45" cy="-3.85" r="1.7"/></g><path d="M-4.85 10.8C-2.62 15.7 2.62 15.7 4.85 10.8C2.62 15.7-2.62 15.7-4.85 10.8Z" fill="#49200f" stroke="#49200f" stroke-linejoin="round" stroke-width="3.25"/></g></svg>`;

/** `?lang=` wins, then the first language of the browser that Pingo has. */
const languageOf = (request: Request, url: URL): keyof typeof siteText => {
  const wanted = [
    url.searchParams.get("lang") ?? "",
    ...(request.headers.get("accept-language") ?? "").split(","),
  ].map((tag) => tag.trim());
  const found = wanted.find((tag) => SUPPORTED.test(tag)) ?? "en";
  return PORTUGUESE.test(found) ? "pt-BR" : "en";
};

const names = {
  "/": "home",
  "/privacy": "privacy",
  "/terms": "terms",
} as const;

const isPage = (path: string): path is keyof typeof names =>
  Object.hasOwn(names, path);

/**
 * The public pages: what Pingo is, its privacy and its terms. They work without
 * a login or a script. `undefined` when the path is not one of them.
 */
export const sitePage = (request: Request): Response | undefined => {
  const url = new URL(request.url);
  // The app serves these pages too, but its own `/` is the editor.
  const isApp = url.hostname === new URL(env.APP_ORIGIN).hostname;
  if (!isPage(url.pathname) || (isApp && url.pathname === "/")) {
    return;
  }
  const language = languageOf(request, url);
  const other = language === "en" ? "pt-BR" : "en";
  const text = siteText[language];
  const name = names[url.pathname];
  const { lead, sections, title } = text[name];
  // A chosen language follows the reader. Otherwise links stay clean.
  const query = url.searchParams.has("lang") ? `?lang=${language}` : "";
  const isHome = name === "home";

  const page = `<!doctype html>
<html data-theme="mel" lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#231c19">
<meta name="description" content="${text.home.lead}">
<title>${isHome ? title : `${title} · Pingo`}</title>
<style>${STYLE}</style>
</head>
<body>
<div class="page ${name}">
<main>
${FACE}
<h1>${title}</h1>
<p class="lead">${lead}</p>
${isHome ? `<a class="open" href="${env.APP_ORIGIN}">${text.openApp}</a>` : ""}
${sections
  .map(
    ({ heading, paragraphs }) =>
      `<section><h2>${heading}</h2>${paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join("")}</section>`
  )
  .join("\n")}
</main>
<footer>
${isHome ? "" : `<a href="/${isApp ? "" : query}">${isApp ? text.openApp : text.back}</a>`}
<a href="/privacy${query}">${text.privacyLink}</a>
<a href="/terms${query}">${text.termsLink}</a>
<a href="${SOURCE_CODE}">${text.sourceCode}</a>
<a href="?lang=${other}" hreflang="${other}" lang="${other}">${text.otherLanguage}</a>
</footer>
</div>
</body>
</html>`;
  return new Response(page, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      vary: "accept-language",
    },
  });
};
