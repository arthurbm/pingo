import { expect, test } from "vitest";
import { deployments as site } from "../../site/deployments.ts";
import { deployments } from "../deployments.ts";
import { problemsOf } from "../scripts/check-live.ts";

const built = {
  commit: "a1b2c3",
  page: '<html lang="en"><script src="/assets/index-Ab1.js"></script>',
  serviceWorker: "install()",
};

const respond = (body: string, status = 200, type = "text/html") =>
  new Response(body, {
    headers: { "content-type": type, "x-pingo-commit": built.commit },
    status,
  });

const json = (body: unknown, status = 200) =>
  respond(JSON.stringify(body), status, "application/json");

const google =
  "https://accounts.google.com/o/oauth2/v2/auth?client_id=1-a.apps.googleusercontent.com" +
  "&redirect_uri=https%3A%2F%2Fdev.pingonotes.com%2Fapi%2Fauth%2Fcallback%2Fgoogle";

/** The internet after a good publication. */
const good = (request: Request) => {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/api/auth/sign-in/social") {
    return json({ redirect: true, url: google });
  }
  if (pathname.startsWith("/api/")) {
    return json({ _tag: "Unauthenticated" }, 401);
  }
  if (pathname === "/privacy" || pathname === "/terms") {
    return respond(`<html lang="${searchParams.get("lang")}">`);
  }
  if (pathname === "/sw.js") {
    return respond(built.serviceWorker, 200, "text/javascript");
  }
  if (pathname.startsWith("/assets/")) {
    // Cloudflare answers these without the Worker.
    return new Response("run()", {
      headers: { "content-type": "text/javascript" },
    });
  }
  return respond(built.page);
};

type Answer = (request: Request) => Response;

const check = (answer: Answer) =>
  problemsOf(
    { ...built, deployment: "development" },
    async (address, init) => await answer(new Request(address, init))
  );

/** The same internet with one address answering something else. */
const except =
  (path: string, other: Answer): Answer =>
  (request) =>
    new URL(request.url).pathname === path ? other(request) : good(request);

test("a good publication has no problems", async () => {
  expect(await check(good)).toEqual([]);
});

const old = (request: Request) => {
  const answer = good(request);
  answer.headers.delete("x-pingo-commit");
  return answer;
};

test.each<[string, Answer, string]>([
  [
    "a page of the version before",
    except("/", () => respond("<html>")),
    "/ is not the page of this build",
  ],
  [
    "a Worker of the version before, with the same page",
    except("/api/browser", old),
    "/api/browser is from none, not a1b2c3",
  ],
  [
    "a file that the page needs and is missing",
    except("/assets/index-Ab1.js", () => respond("Not found", 404)),
    "/assets/index-Ab1.js answered 404",
  ],
  [
    "a page instead of a file",
    except("/assets/index-Ab1.js", () => respond(built.page)),
    "/assets/index-Ab1.js is a page",
  ],
  [
    "a service worker of the version before",
    except("/sw.js", () => respond("old()")),
    "/sw.js is not the one of this build",
  ],
  [
    "a Worker that cannot read its database",
    except("/api/browsers", () => respond("", 500)),
    "/api/browsers answered 500 instead of 401",
  ],
  [
    "a Worker without its Google client",
    except("/api/auth/sign-in/social", () =>
      json({ url: google.replace("1-a.apps.googleusercontent.com", "") })
    ),
    "Signing in does not lead to Google",
  ],
  [
    "a sign-in that comes back to another deployment",
    except("/api/auth/sign-in/social", () =>
      json({ url: google.replace("dev.", "app.") })
    ),
    "Signing in does not lead to Google",
  ],
])("%s is a problem", async (_, answer, problem) => {
  expect(await check(answer)).toEqual([problem]);
});

test("data for a request without a session stops at once, whatever the version", async () => {
  const leak = except("/api/export", () =>
    old(new Request("https://dev.pingonotes.com/"))
  );
  // Not one more problem that a second try may forgive.
  await expect(check(leak)).rejects.toThrow("/api/export answered 200");
});

test("signing in is only tried when the rest is right", async () => {
  const asked: string[] = [];
  await check((request) => {
    asked.push(new URL(request.url).pathname);
    return except("/", () => respond("<html>"))(request);
  });
  expect(asked).not.toContain("/api/auth/sign-in/social");
});

test("the app never asks for an address of the landing page", () => {
  const landing = Object.values(site).flatMap(({ domains }) => domains);
  const app = Object.values(deployments).flatMap(({ domains }) => domains);
  expect(landing).toContain("pingonotes.com");
  expect(app.filter((domain) => landing.includes(domain))).toEqual([]);
});
