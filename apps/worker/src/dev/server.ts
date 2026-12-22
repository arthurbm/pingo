import { env } from "cloudflare:workers";
import development from "./index.ts";

/** The local server's Worker. Google is emulated by the Vite plugin next to it. */

export { OwnerObject } from "./index.ts";

const GOOGLE_AUTHORIZE = "https://accounts.google.com/";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";

// Better Auth has no setting for the token address, so its call is redirected.
const reach = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const request = new Request(input, init);
  return reach(
    request.url === GOOGLE_TOKEN
      ? new Request(`${env.APP_ORIGIN}/oauth2/token`, request)
      : request
  );
};

const anyAddress = () =>
  `10.${crypto.getRandomValues(new Uint8Array(3)).join(".")}`;

export default {
  async fetch(received) {
    const request = new Request(received) as typeof received;
    // One machine signs in more often than the limit for one address allows.
    request.headers.set("cf-connecting-ip", anyAddress());
    const response = await development.fetch(request);
    if (!request.url.endsWith("/api/auth/sign-in/social")) {
      return response;
    }
    return new Response(
      (await response.text()).replace(GOOGLE_AUTHORIZE, `${env.APP_ORIGIN}/`),
      response
    );
  },
} satisfies ExportedHandler;
