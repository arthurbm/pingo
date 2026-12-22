import type { Plugin } from "vite";
import { build } from "vite";

const SOURCE = new URL("src/appearance/first-paint.ts", import.meta.url)
  .pathname;
const NAME = "first-paint.js";

/** One file without imports, because a module would run after the first paint. */
const compile = async () => {
  const built = await build({
    build: {
      copyPublicDir: false,
      modulePreload: false,
      rolldownOptions: { input: SOURCE, output: { format: "iife" } },
      write: false,
    },
    configFile: false,
    logLevel: "error",
  });
  const [first] = [built].flat();
  const chunk =
    first && "output" in first
      ? first.output.find((output) => output.type === "chunk")
      : undefined;
  if (!chunk) {
    throw new Error(`${SOURCE} compiled to nothing`);
  }
  return chunk.code;
};

/**
 * Puts `src/appearance/first-paint.ts` in the page, after its styles. The file
 * has a hash in its name, and the service worker keeps it with the others, so
 * the installed app also opens in its theme without a connection.
 */
export const firstPaint = (): Plugin => {
  let isServer = false;
  return {
    applyToEnvironment: ({ name }) => name === "client",
    async buildStart() {
      if (!isServer) {
        this.emitFile({ name: NAME, source: await compile(), type: "asset" });
      }
    },
    configResolved({ command }) {
      isServer = command === "serve";
    },
    configureServer({ middlewares }) {
      middlewares.use(`/${NAME}`, (_, response, next) => {
        compile().then((code) => {
          response.setHeader("content-type", "text/javascript");
          response.end(code);
        }, next);
      });
    },
    name: "pingo:first-paint",
    transformIndexHtml: {
      handler: (_, { bundle }) => {
        const built = Object.values(bundle ?? {}).find(
          (output) => output.type === "asset" && output.names.includes(NAME)
        );
        if (bundle && !built) {
          throw new Error(`The build has no ${NAME}`);
        }
        const src = `/${built?.fileName ?? NAME}`;
        return [{ attrs: { src }, injectTo: "head", tag: "script" }];
      },
      order: "post",
    },
  };
};
