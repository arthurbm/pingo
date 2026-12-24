import type { APIRoute } from "astro";
import { SITE_ADDRESS } from "../../domain.ts";
import { en } from "../text/en.ts";
import { pt } from "../text/pt.ts";

const stories = [pt, en];
const addressOf = (folder: string) => `${SITE_ADDRESS}/${folder}/`;

/** Tells search engines that both pages exist and are one story. */
const alternates = [
  ...stories.map(({ folder, tag }) => [tag, addressOf(folder)]),
  ["x-default", `${SITE_ADDRESS}/`],
]
  .map(
    ([tag, address]) =>
      `<xhtml:link rel="alternate" hreflang="${tag}" href="${address}"/>`
  )
  .join("");

export const GET: APIRoute = () =>
  new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${stories.map(({ folder }) => `<url><loc>${addressOf(folder)}</loc>${alternates}</url>`).join("\n")}
</urlset>
`,
    { headers: { "content-type": "application/xml" } }
  );
