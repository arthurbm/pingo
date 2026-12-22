import { emulatedGoogle } from "@pingo/emulated-google";
import type { Plugin } from "vite";

/** Synthetic people for trying the app by hand. Invite the ones you need. */
const people = [
  { email: "ana@example.com", subject: "100000000000000000001" },
  { email: "bruno@example.com", subject: "100000000000000000002" },
];

/** Serves an emulated Google from the local server, next to the app. */
export const emulatedGooglePlugin = (origin: string): Plugin => ({
  apply: "serve",
  configureServer(server) {
    const google = emulatedGoogle({
      baseUrl: origin,
      people,
      redirectUri: `${origin}/api/auth/callback/google`,
    });
    server.middlewares.use(async (request, response, next) => {
      try {
        const chunks: Buffer[] = [];
        const isPost = request.method === "POST";
        const url = new URL(request.url ?? "/", origin);
        if (!/^\/(?:o\/|oauth2\/|emulated-google\/)/u.test(url.pathname)) {
          next();
          return;
        }
        if (isPost) {
          for await (const chunk of request) {
            chunks.push(chunk);
          }
        }
        const answer = await google(
          new Request(url, {
            body: isPost ? Buffer.concat(chunks) : null,
            headers: {
              "content-type": request.headers["content-type"] ?? "text/plain",
            },
            method: request.method ?? "GET",
          })
        );
        if (!answer) {
          next();
          return;
        }
        response.writeHead(answer.status, Object.fromEntries(answer.headers));
        response.end(Buffer.from(await answer.arrayBuffer()));
      } catch (error) {
        next(error);
      }
    });
  },
  name: "pingo:emulated-google",
});
