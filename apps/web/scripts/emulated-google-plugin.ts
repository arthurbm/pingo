import type { IncomingMessage } from "node:http";
import { buffer } from "node:stream/consumers";
import { emulatedGoogle } from "@pingo/emulated-google";
import type { Plugin } from "vite";

/** Synthetic people for trying the app by hand. Invite the ones you need. */
const people = [
  { email: "ana@example.com", subject: "100000000000000000001" },
  { email: "bruno@example.com", subject: "100000000000000000002" },
];

const toRequest = async (request: IncomingMessage, origin: string) =>
  new Request(new URL(request.url ?? "/", origin), {
    body: request.method === "POST" ? await buffer(request) : null,
    headers: {
      "content-type": request.headers["content-type"] ?? "text/plain",
    },
    method: request.method ?? "GET",
  });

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
      // Reading the body of a request that is not Google's would lose it.
      if (!google.answers(new URL(request.url ?? "/", origin).pathname)) {
        next();
        return;
      }
      try {
        const answer = await google.fetch(await toRequest(request, origin));
        response.writeHead(answer.status, Object.fromEntries(answer.headers));
        response.end(Buffer.from(await answer.arrayBuffer()));
      } catch (error) {
        next(error);
      }
    });
  },
  name: "pingo:emulated-google",
});
