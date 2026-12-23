import { readFileSync } from "node:fs";
import type { Fetch } from "@pingo/publishing";
import { commitIn, fail, reach, untilFine } from "@pingo/publishing";
import type { Deployment } from "../deployments.ts";
import { deployments } from "../deployments.ts";
import { PINGO_IS_OPEN } from "../src/settings.ts";
import { en } from "../src/text/en.ts";
import { pt } from "../src/text/pt.ts";
import { links } from "../src/text/story.ts";
import { deploymentCalled, SITE } from "./build.ts";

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

/** Everything that is wrong with what is online. Nothing means it is fine. */
export const problemsOf = (
  { commit, deployment, pages }: Published,
  fetch: Fetch
): Promise<readonly string[]> => {
  const [host = "", ...others] = deployments[deployment].domains;
  const site = `https://${host}`;
  const { get, isRight, wait } = reach(fetch);
  const read = (address: string, language: string) =>
    get(address, { headers: { "accept-language": language } });

  const checkStory = async ({ folder, tag }: typeof pt) => {
    const [root, page, lost] = await Promise.all([
      read(`${site}/`, tag),
      get(`${site}/${folder}/`),
      read(`${site}/nobody-wrote-this`, tag),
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

  return wait([
    checkStory(pt),
    checkStory(en),
    ...["/privacy", "/terms"].flatMap((path) =>
      [pt.tag, en.tag].map((tag) => checkInTheApp(path, tag))
    ),
    ...others.map(checkOther),
    checkApp(),
  ]);
};

/** Compares what is online with what this folder last built. */
export const checkOnline = async (deployment: Deployment) => {
  const pageOf = (folder: string) =>
    readFileSync(`${SITE}dist/${folder}/index.html`, "utf8");
  const published = {
    commit: commitIn(SITE),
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
