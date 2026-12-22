import { readFileSync } from "node:fs";
import type { Deployment } from "../deployments.ts";
import { deployments } from "../deployments.ts";
import { PINGO_IS_OPEN } from "../src/settings.ts";
import { en } from "../src/text/en.ts";
import { pt } from "../src/text/pt.ts";
import { links } from "../src/text/story.ts";
import { deploymentCalled, fail, SITE } from "./build.ts";
import { commitHere } from "./upload.ts";

/** What was published, to compare with what is online. */
interface Published {
  readonly commit: string;
  readonly deployment: Deployment;
  /** The pages that were uploaded, by folder. */
  readonly pages: { readonly en: string; readonly pt: string };
}

const LANG = /<html[^>]* lang="(?<value>[^"]*)"/u;
const TITLE = /<meta content="(?<value>[^"]*)" property="og:title"/u;
const IMAGE = /<meta content="(?<value>[^"]*)" property="og:image"/u;
const BUTTON = /<a data-main-button href="(?<value>[^"]*)"/gu;

const attributeIn = (attribute: RegExp, html: string) =>
  attribute.exec(html)?.groups?.value;

type Fetch = (address: string, init: RequestInit) => Promise<Response>;

/** No answer at all: no address, no certificate or no time left. */
class Unreachable extends Error {
  constructor(host: string, options: { readonly cause: unknown }) {
    const { cause, name } = options.cause as Error;
    const { code = name } = (cause ?? {}) as { readonly code?: string };
    super(`${host} could not be reached (${code})`, options);
  }
}

/** Everything that is wrong with what is online. Nothing means it is fine. */
export const problemsOf = async (
  { commit, deployment, pages }: Published,
  fetch: Fetch
): Promise<readonly string[]> => {
  const [host = "", ...others] = deployments[deployment].domains;
  const site = `https://${host}`;
  const problems = new Set<string>();
  const isRight = (condition: boolean, problem: string) => {
    if (!condition) {
      problems.add(problem);
    }
  };

  const get = async (address: string, language?: string) => {
    try {
      const response = await fetch(address, {
        headers: language === undefined ? {} : { "accept-language": language },
        redirect: "manual",
        signal: AbortSignal.timeout(10_000),
      });
      const { headers, status } = response;
      return { headers, status, text: await response.text() };
    } catch (error) {
      throw new Unreachable(new URL(address).host, { cause: error });
    }
  };

  const checkStory = async ({ folder, tag }: typeof pt) => {
    const [root, page, lost] = await Promise.all([
      get(`${site}/`, tag),
      get(`${site}/${folder}/`),
      get(`${site}/nobody-wrote-this`, tag),
    ]);
    for (const [name, answer] of [
      [`/ in ${tag}`, root],
      [`/${folder}/`, page],
    ] as const) {
      const { headers, status, text } = answer;
      isRight(status === 200, `${name} answered ${status}`);
      isRight(attributeIn(LANG, text) === tag, `${name} is not in ${tag}`);
      isRight(text === pages[folder], `${name} is not the page of this build`);
      isRight(
        headers.has("x-robots-tag") === (deployment === "development"),
        `${name} has the wrong rule for search engines`
      );
    }
    isRight(
      root.headers.get("vary")?.toLowerCase().includes("accept-language") ===
        true,
      `/ in ${tag} does not vary by language`
    );
    const online = root.headers.get("x-pingo-commit");
    isRight(online === commit, `/ in ${tag} is from ${online}, not ${commit}`);
    isRight(
      lost.status === 404 && attributeIn(LANG, lost.text) === tag,
      `A lost address in ${tag} answered ${lost.status} in ${attributeIn(LANG, lost.text)}`
    );

    const buttons = [...page.text.matchAll(BUTTON)].map(
      ({ groups }) => groups?.value
    );
    const target = PINGO_IS_OPEN ? links.app : links.code;
    isRight(
      buttons.length > 0 && buttons.every((href) => href === target),
      `The button of /${folder}/ does not lead to ${target}`
    );

    isRight(
      Boolean(attributeIn(TITLE, page.text)),
      `/${folder}/ has no preview title`
    );
    const image = attributeIn(IMAGE, page.text);
    const { headers, status } = image
      ? await get(`${site}${new URL(image).pathname}`)
      : { headers: new Headers(), status: 0 };
    isRight(
      status === 200 && headers.get("content-type") === "image/png",
      `The preview image of /${folder}/ answered ${status}`
    );
  };

  const checkInTheApp = async (path: string, tag: string) => {
    const address = `${path}?lang=${tag}`;
    const { headers, status } = await get(`${site}${address}`);
    isRight(
      status === 302 && headers.get("location") === `${links.app}${address}`,
      `${address} does not lead to the app`
    );
    const page = await get(`${links.app}${address}`);
    isRight(
      page.status === 200 && attributeIn(LANG, page.text) === tag,
      `The app does not show ${address}`
    );
  };

  const checkOther = async (other: string) => {
    const { headers, status } = await get(`https://${other}/en/?a=1`);
    isRight(
      status === 301 && headers.get("location") === `${site}/en/?a=1`,
      `${other} does not lead to ${host}`
    );
  };

  const checkApp = async () => {
    const { status } = await get(`${links.app}/api/browser`);
    isRight(status === 401, `The app answered ${status} instead of 401`);
  };

  const checks = await Promise.allSettled([
    checkStory(pt),
    checkStory(en),
    ...["/privacy", "/terms"].flatMap((path) =>
      [pt.tag, en.tag].map((tag) => checkInTheApp(path, tag))
    ),
    ...others.map(checkOther),
    checkApp(),
  ]);
  for (const result of checks) {
    if (result.status === "rejected") {
      if (!(result.reason instanceof Unreachable)) {
        throw result.reason;
      }
      problems.add(result.reason.message);
    }
  }
  return [...problems];
};

/** A new version reaches every place in seconds, and a certificate takes longer. */
export const untilFine = async (check: () => Promise<readonly string[]>) => {
  const end = Date.now() + 60_000;
  let problems = await check();
  while (problems.length > 0 && Date.now() < end) {
    // biome-ignore lint/performance/noAwaitInLoops: one try after the other.
    await new Promise((resolve) => setTimeout(resolve, 5000));
    problems = await check();
  }
  return problems;
};

/** Compares what is online with what this folder last built. */
export const checkOnline = async (deployment: Deployment) => {
  const pageOf = (folder: string) =>
    readFileSync(`${SITE}dist/${folder}/index.html`, "utf8");
  const published = {
    commit: commitHere(),
    deployment,
    pages: { en: pageOf("en"), pt: pageOf("pt") },
  };
  const problems = await untilFine(() => problemsOf(published, fetch));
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
