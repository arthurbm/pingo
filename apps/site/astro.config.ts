import { createHash } from "node:crypto";
import { defineConfig, fontProviders } from "astro/config";
import { SITE_ADDRESS } from "./domain.ts";
import { previewImages } from "./scripts/preview-images-route.ts";
import { KEEP_LANGUAGE } from "./src/language.ts";
import { START_MOVING } from "./src/moves.ts";
import { COUNTER, COUNTER_ANSWERS } from "./src/visits.ts";

const hashOf = (script: string) =>
  `sha256-${createHash("sha256").update(script).digest("base64")}` as const;

export default defineConfig({
  build: {
    // `pt/404.html` instead of `pt/404/index.html`, where Cloudflare looks.
    format: "preserve",
    // One answer has everything the text needs. Nothing blocks the first paint.
    inlineStylesheets: "always",
  },
  devToolbar: { enabled: false },
  fonts: [
    {
      cssVariable: "--font-atkinson",
      // In styles.css, with a bold as wide as this one, so no line breaks twice.
      fallbacks: ["Pingo fallback", "system-ui", "sans-serif"],
      name: "Atkinson Hyperlegible Next",
      optimizedFallbacks: false,
      options: {
        variants: [
          {
            src: ["@pingo/theme/fonts/latin.woff2"],
            style: "normal",
            weight: "200 800",
          },
        ],
      },
      provider: fontProviders.local(),
    },
  ],
  integrations: [previewImages],
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        `connect-src 'self' ${COUNTER_ANSWERS}`,
        "base-uri 'none'",
        "form-action 'none'",
        "object-src 'none'",
      ],
      // Astro allows its own scripts. These run before it, on purpose.
      scriptDirective: {
        hashes: [hashOf(KEEP_LANGUAGE), hashOf(START_MOVING)],
        resources: ["'self'", COUNTER],
      },
    },
  },
  site: SITE_ADDRESS,
  trailingSlash: "always",
});
