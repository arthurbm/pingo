import { createHash } from "node:crypto";
import { defineConfig, fontProviders } from "astro/config";
import { previewImages } from "./scripts/preview-images-route.ts";
import { KEEP_LANGUAGE } from "./src/language.ts";

const languageHash = createHash("sha256")
  .update(KEEP_LANGUAGE)
  .digest("base64");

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
      fallbacks: ["system-ui", "sans-serif"],
      name: "Atkinson Hyperlegible Next",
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
        "base-uri 'none'",
        "form-action 'none'",
        "object-src 'none'",
      ],
      // Astro allows its own scripts. This one runs before it, on purpose.
      scriptDirective: { hashes: [`sha256-${languageHash}`] },
    },
  },
  site: "https://pingonotes.com",
  trailingSlash: "always",
});
