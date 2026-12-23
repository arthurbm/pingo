import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Fetch } from "@pingo/publishing";
import { commitIn, fail, reach, untilFine } from "@pingo/publishing";
import type { Deployment } from "../deployments.ts";
import { deployments } from "../deployments.ts";
import { OUTPUT } from "./build.ts";
import { deploymentCalled, WEB } from "./cf.ts";

/** What was published, to compare with what is online. */
interface Published {
  readonly commit: string;
  readonly deployment: Deployment;
  /** The page of the app, and what keeps it on a device. */
  readonly page: string;
  readonly serviceWorker: string;
}

const FILE = /(?:src|href)="(?<path>\/assets\/[^"]+)"/gu;

/** Everything that reads a person's data. */
const PRIVATE = ["/api/browser", "/api/browsers", "/api/export", "/api/live"];

/** Well formed, and of nobody. The Worker has to look for it in the database. */
const STRANGER = `__Host-pingo-browser=${"A".repeat(43)}`;

/**
 * Everything that is wrong with what is online. Nothing means it is fine.
 *
 * For a while after a publication two versions answer, and some requests fail.
 * So each answer has to say that it is from this commit, and one that does not
 * is a problem like any other: `untilFine` asks again. Only one thing is never
 * forgiven, whichever version did it: data for somebody without a session.
 */
export const problemsOf = async (
  { commit, deployment, page, serviceWorker }: Published,
  fetch: Fetch
): Promise<readonly string[]> => {
  const origin = `https://${deployments[deployment].app}`;
  const { get, isRight, wait } = reach(fetch);

  /** For what the Worker answers. Files come from Cloudflare without it. */
  const ask = async (path: string, status: number, init?: RequestInit) => {
    const answer = await get(`${origin}${path}`, init);
    const online = answer.headers.get("x-pingo-commit") ?? "none";
    isRight(
      answer.status === status,
      `${path} answered ${answer.status} instead of ${status}`
    );
    isRight(
      answer.status !== status || online === commit,
      `${path} is from ${online}, not ${commit}`
    );
    return answer;
  };

  const checkPage = async () => {
    const { text } = await ask("/", 200);
    isRight(text === page, "/ is not the page of this build");
  };

  const checkFile = async (path: string) => {
    const { headers, status } = await get(`${origin}${path}`);
    isRight(status === 200, `${path} answered ${status}`);
    isRight(
      status !== 200 || !headers.get("content-type")?.includes("text/html"),
      `${path} is a page`
    );
  };

  const checkServiceWorker = async () => {
    const { text } = await ask("/sw.js", 200);
    isRight(text === serviceWorker, "/sw.js is not the one of this build");
  };

  const checkText = async (path: string) => {
    const { text } = await ask(`${path}?lang=en`, 200);
    isRight(text.includes('lang="en"'), `${path} is not in the language asked`);
  };

  const checkPrivate = async (path: string, cookie?: string) => {
    const { status } = await ask(path, 401, {
      headers: cookie === undefined ? {} : { cookie },
    });
    if (status < 400) {
      throw new Error(
        `${path} answered ${status} to somebody without a session`
      );
    }
  };

  /**
   * Leaves one short row in the database, so it comes last and once. It needs
   * the secrets, which a publication from GitHub leaves as they are.
   */
  const checkSignIn = async () => {
    const { status, text } = await ask("/api/auth/sign-in/social", 200, {
      body: "{}",
      headers: { "content-type": "application/json", origin },
      method: "POST",
    });
    if (status !== 200) {
      return;
    }
    const target = URL.parse(JSON.parse(text).url);
    isRight(
      target?.origin === "https://accounts.google.com" &&
        Boolean(target.searchParams.get("client_id")) &&
        target.searchParams.get("redirect_uri") ===
          `${origin}/api/auth/callback/google`,
      "Signing in does not lead to Google"
    );
  };

  const files = [...page.matchAll(FILE)].map(({ groups }) => groups?.path);
  const problems = await wait([
    checkPage(),
    checkServiceWorker(),
    ...files.map((path = "") => checkFile(path)),
    checkText("/privacy"),
    checkText("/terms"),
    ...PRIVATE.map((path) => checkPrivate(path)),
    checkPrivate("/api/browser", STRANGER),
    checkPrivate("/api/browser", "pingo-dev-owner=dev"),
  ]);
  return problems.length > 0 ? problems : wait([checkSignIn()]);
};

/**
 * How long two versions may answer side by side, in seconds. It took about a
 * minute at most when measured. See docs/backup.md.
 */
const BOTH_VERSIONS = 180;

/** Compares what is online with what this folder last built. */
export const checkOnline = async (deployment: Deployment) => {
  const fileOf = (name: string) =>
    readFileSync(join(OUTPUT, "assets", name), "utf8");
  const published = {
    commit: commitIn(WEB),
    deployment,
    page: fileOf("index.html"),
    serviceWorker: fileOf("sw.js"),
  };
  const problems = await untilFine(
    () => problemsOf(published, fetch),
    BOTH_VERSIONS
  );
  if (problems.length > 0) {
    fail(
      ["What is online is not right:", ...problems.map((it) => `- ${it}`)].join(
        "\n"
      )
    );
  }
  console.log(`${deployment} is online and right, from ${published.commit}`);
};

if (import.meta.main) {
  await checkOnline(deploymentCalled(process.argv[2]));
}
