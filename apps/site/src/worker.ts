import { APP_ADDRESS } from "../domain.ts";

interface Files {
  readonly fetch: (request: Request) => Promise<Response>;
}

interface Env {
  readonly ASSETS: Files;
  /** The tag is the commit. See scripts/upload.ts. */
  readonly VERSION: { readonly tag: string };
}

/** Every language of the page, by the first folder of its address. */
const TAGS = { en: "en", pt: "pt-BR" } as const;

type Folder = keyof typeof TAGS;

const SUPPORTED = /^(?:pt|en)\b/iu;

/**
 * The first language of the browser that the page has, or English. Without any
 * preference it is Portuguese, the original: that is how the services that
 * build link previews ask.
 */
const folderFor = (header: string | null): Folder => {
  const tags = (header ?? "").split(",").map((tag) => tag.trim());
  if (tags.every((tag) => tag === "" || tag.startsWith("*"))) {
    return "pt";
  }
  const found = tags.find((tag) => SUPPORTED.test(tag)) ?? "en";
  return found.toLowerCase().startsWith("pt") ? "pt" : "en";
};

const redirect = (location: string, status: 301 | 302) =>
  new Response(null, { headers: { location }, status });

/** Google's consent screen points here, and the app has the pages. */
const IN_THE_APP = /^\/(?:privacy|terms)(?=\/?$)/u;

/** Icons and the sitemap are for machines, and speak no language. */
const FOR_MACHINES = /^\/(?:pingo-[a-z0-9-]+\.png|sitemap\.xml)$/u;

const IN_A_LANGUAGE = /^\/(?:pt|en)(?:\/|$)/u;

/** Chooses the page. Files under `/_astro/` never come through here. */
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice("www.".length);
      return redirect(url.href, 301);
    }
    const [inTheApp] = IN_THE_APP.exec(url.pathname) ?? [];
    if (inTheApp) {
      return redirect(`${APP_ADDRESS}${inTheApp}${url.search}`, 302);
    }
    if (IN_A_LANGUAGE.test(url.pathname) || FOR_MACHINES.test(url.pathname)) {
      return env.ASSETS.fetch(request);
    }

    // The root, and any lost address, answer in the visitor's language.
    const folder = folderFor(request.headers.get("accept-language"));
    const page = await env.ASSETS.fetch(
      new Request(new URL(`/${folder}${url.pathname}`, url), request)
    );
    const response = new Response(page.body, page);
    response.headers.set("content-language", TAGS[folder]);
    response.headers.set("vary", "Accept-Language");
    // How a publication proves that it is the one online.
    response.headers.set("x-pingo-commit", env.VERSION.tag);
    return response;
  },
};
