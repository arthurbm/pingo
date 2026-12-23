import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { deployments as site } from "../../../apps/site/deployments.ts";
import { deployments as app } from "../../../apps/web/deployments.ts";
import { decide } from "./changes.ts";

/**
 * The first job of `.github/workflows/publish.yml`: says what to publish, where
 * to, and since when the checks have to look.
 */
const {
  APP_IN_PRODUCTION,
  GITHUB_EVENT_NAME,
  GITHUB_OUTPUT = "/dev/stdout",
  GITHUB_REF_NAME: branch = "",
  GITHUB_REPOSITORY: repository = "",
  GITHUB_SHA: commit = "",
  GITHUB_STEP_SUMMARY = "/dev/stdout",
} = process.env;

/** One branch for each environment, and no other one publishes. */
const ENVIRONMENTS: Record<string, keyof typeof site> = {
  dev: "development",
  main: "production",
};
const environment = ENVIRONMENTS[branch];
if (!environment) {
  throw new Error(`Nothing is published from ${branch}`);
}

const ask = (command: string, ...args: readonly string[]) =>
  execFileSync(command, args, { encoding: "utf8" }).trim();

const addresses = {
  app: `https://${app[environment].app}`,
  site: `https://${site[environment].domains[0]}`,
};
const packages = { app: "@pingo/web", site: "@pingo/site" };

interface Deployment {
  readonly commitOid: string;
  readonly statuses: {
    readonly nodes: readonly {
      readonly environmentUrl: string | null;
      readonly state: string;
    }[];
  };
}

/**
 * GitHub notes every job that publishes, with its address. It succeeds only
 * after the check of what is online. The next one makes it inactive, so any of
 * its states counts, not only the last. An app that is not among the last 100
 * is published again, which does no harm.
 */
const deployed = JSON.parse(
  ask(
    "gh",
    "api",
    "graphql",
    "-f",
    `owner=${repository.split("/")[0]}`,
    "-f",
    `name=${repository.split("/")[1]}`,
    "-f",
    `environment=${environment}`,
    "-f",
    `query=query($owner: String!, $name: String!, $environment: String!) {
      repository(owner: $owner, name: $name) {
        deployments(environments: [$environment], first: 100, orderBy: {field: CREATED_AT, direction: DESC}) {
          nodes { commitOid statuses(first: 20) { nodes { environmentUrl state } } }
        }
      }
    }`,
    "--jq",
    ".data.repository.deployments.nodes"
  )
) as readonly Deployment[];

const lastAt = (address: string) =>
  deployed.find(({ statuses }) =>
    statuses.nodes.some(
      ({ environmentUrl, state }) =>
        state === "SUCCESS" && environmentUrl === address
    )
  )?.commitOid;

const lastGreen = ask(
  "gh",
  "run",
  "list",
  "--workflow=publish.yml",
  `--branch=${branch}`,
  "--status=success",
  "--limit=1",
  "--json=headSha",
  "--jq=.[0].headSha // empty"
);

const decision = decide({
  appIsOn: APP_IN_PRODUCTION === "on",
  commit,
  environment,
  // Zero is the only answer that means "not affected".
  isAffected: (name, since) =>
    spawnSync("pnpm", [
      "exec",
      "turbo",
      "query",
      "affected",
      "--packages",
      packages[name],
      "--base",
      since,
      "--head",
      commit,
      "--exit-code",
    ]).status !== 0,
  // A commit that Git does not know is before none.
  isBefore: (one, other) =>
    spawnSync("git", ["merge-base", "--is-ancestor", one, other]).status === 0,
  lastGreen: lastGreen || undefined,
  manual: GITHUB_EVENT_NAME === "workflow_dispatch",
  published: { app: lastAt(addresses.app), site: lastAt(addresses.site) },
  tip: ask("git", "rev-parse", `origin/${branch}`),
});

/** No commit has this name, so Turborepo takes everything as changed. */
const EVERYTHING = "0".repeat(40);
const base =
  decision.from.length > 0
    ? ask("git", "merge-base", "--octopus", ...decision.from)
    : EVERYTHING;

appendFileSync(
  GITHUB_OUTPUT,
  `${[
    `app=${decision.app}`,
    `app-address=${addresses.app}`,
    `base=${base}`,
    `environment=${environment}`,
    `site=${decision.site}`,
    `site-address=${addresses.site}`,
  ].join("\n")}\n`
);
appendFileSync(
  GITHUB_STEP_SUMMARY,
  `${decision.notes.map((note) => `- ${note}`).join("\n")}\n`
);
for (const note of decision.notes) {
  console.log(`::notice title=Publish to ${environment}::${note}`);
}
