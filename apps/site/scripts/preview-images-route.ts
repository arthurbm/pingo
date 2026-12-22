import type { AstroIntegration } from "astro";

/**
 * The drawing that becomes the preview image of each language. It exists only
 * while developing: preview-images.ts photographs it, and no build has it.
 */
export const previewImages: AstroIntegration = {
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev") {
        injectRoute({
          entrypoint: "./src/preview/preview-image.astro",
          pattern: "/preview/[folder]",
        });
      }
    },
  },
  name: "pingo:preview-images",
};
