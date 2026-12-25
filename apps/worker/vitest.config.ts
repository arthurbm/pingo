import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { EMULATED_CLIENT, emulatedGoogle } from "@pingo/emulated-google";
import { defineConfig } from "vitest/config";

/** Google's real addresses, which the Worker and its tests call as usual. */
const GOOGLE_HOSTS =
  /^https:\/\/(?:accounts\.google|oauth2\.googleapis)\.com\//u;
const GOOGLE = "https://accounts.google.com";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const google = emulatedGoogle({
        baseUrl: GOOGLE,
        redirectUri: "https://pingo.test/api/auth/callback/google",
      });
      return {
        config: "../web/cloudflare.config.ts",
        main: "./src/dev/index.ts",
        miniflare: {
          bindings: {
            APP_ORIGIN: "https://pingo.test",
            BETTER_AUTH_SECRET: "only-for-tests-0123456789abcdefghij",
            GOOGLE_CLIENT_ID: EMULATED_CLIENT.id,
            GOOGLE_CLIENT_SECRET: EMULATED_CLIENT.secret,
            MIGRATIONS: await readD1Migrations("./migrations"),
            VERSION: { id: "", tag: "a1b2c3", timestamp: "" },
          },
          /** The Worker's whole internet. Nothing real can be reached. */
          outboundService: async (request) => {
            const answer = GOOGLE_HOSTS.test(request.url)
              ? await google.fetch(
                  // Google serves the token endpoint from another host and path.
                  new Request(
                    request.url.replace(
                      "https://oauth2.googleapis.com/token",
                      `${GOOGLE}/oauth2/token`
                    ),
                    {
                      body:
                        request.method === "GET" ? null : await request.text(),
                      headers: [...request.headers],
                      method: request.method,
                    }
                  )
                )
              : undefined;
            return new Response(await answer?.arrayBuffer(), {
              headers: [...(answer?.headers ?? [])],
              status: answer?.status ?? 599,
            });
          },
        },
      };
    }),
  ],
  test: {
    // Read as text. Without this it arrives empty.
    css: { include: [/\.css/u] },
    // Every test file starts a new `workerd`, which asks for each module again.
    // Joined into a few files, these make the suite twice as fast.
    deps: {
      optimizer: {
        ssr: {
          enabled: true,
          include: [
            "@effect/platform-cloudflare",
            "@effect/sql-sqlite-do",
            "better-auth",
            "effect",
            "effect/http",
            "effect/http-api",
            "effect/sql",
          ],
          rolldownOptions: { external: [/^cloudflare:/u, /^node:/u] },
        },
      },
    },
    // With its file cache, Vitest sends every known module to each new test
    // file in one message. Effect and Better Auth together pass the 32 MiB that
    // `workerd` accepts, and it stops.
    fsModuleCache: false,
    maxWorkers: 2,
    setupFiles: ["./test/setup.ts"],
    // Each takes about a second, but the first of a file also starts `workerd`.
    // On a busy computer that alone passed the usual five.
    testTimeout: 20_000,
  },
});
