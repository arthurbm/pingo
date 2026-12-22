import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import type { Deployment } from "../deployments.ts";
import { deployments } from "../deployments.ts";
import { deploymentCalled, fail, SITE } from "./build.ts";

interface Worker {
  readonly name: string;
  readonly references: {
    readonly domains?: readonly { readonly hostname: string }[];
  };
}

/** The commit of this folder, which says so when something was changed since. */
export const commitHere = () =>
  execFileSync(
    "git",
    ["describe", "--always", "--dirty", "--abbrev=40", "--exclude=*"],
    { cwd: SITE, encoding: "utf8" }
  ).trim();

/**
 * Why this publication must stop, if it must. An address goes to another
 * Worker only when its name was typed, on a computer and in GitHub alike.
 * One that no Worker has may still have a DNS record, which would be replaced.
 */
export const refusalOf = (
  deployment: Deployment,
  workers: readonly Worker[],
  take: readonly string[]
): string | undefined => {
  const { domains, name } = deployments[deployment];
  const strange = take.find((domain) => !domains.includes(domain));
  if (strange) {
    return `${deployment} does not use ${strange}, so it cannot take it.`;
  }
  const holderOf = (domain: string) =>
    workers.find(({ references }) =>
      references.domains?.some(({ hostname }) => hostname === domain)
    )?.name;
  const missing = domains.filter(
    (domain) => holderOf(domain) !== name && !take.includes(domain)
  );
  if (missing.length === 0) {
    return;
  }
  const flags = [...take, ...missing].map((domain) => `--take ${domain}`);
  return [
    `Nothing was published, because ${name} does not have every address yet.`,
    ...missing.map(
      (domain) => `- ${domain} is on ${holderOf(domain) ?? "no Worker"}.`
    ),
    "Publishing takes them from wherever they are now, DNS records included.",
    `To do that, add ${flags.join(" ")}`,
  ].join("\n");
};

const PAGE = 100;

const ID = /[0-9a-f]{32}/gu;

const listWorkers = (page = 1): readonly Worker[] => {
  try {
    const answer = execFileSync(
      "pnpm",
      ["exec", "cf", "workers", "list", `--per-page=${PAGE}`, `--page=${page}`],
      { cwd: SITE, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );
    const workers = JSON.parse(answer) as readonly Worker[];
    return workers.length < PAGE
      ? workers
      : [...workers, ...listWorkers(page + 1)];
  } catch (error) {
    // Whoever reads the log needs the reason, and nobody needs the account.
    const { message, stderr } = error as Error & { stderr?: string };
    const reason = (stderr || message).trim().replaceAll(ID, "<id>");
    return fail(
      `${reason}\nThe Workers could not be listed, so nothing was published. On a computer, check the login with \`pnpm --filter @pingo/site exec cf auth whoami\`. In GitHub, check the token.`
    );
  }
};

/** Uploads exactly what was built, and connects its addresses. */
export const upload = (deployment: Deployment, take: readonly string[]) => {
  const refusal = refusalOf(deployment, listWorkers(), take);
  if (refusal) {
    fail(refusal);
  }
  // With a screen, `cf` asks before it takes an address, gets no answer here
  // and leaves the new version without it. It has been answered above, so `cf`
  // never sees the screen.
  const output = execFileSync(
    "pnpm",
    [
      "exec",
      "cf",
      "deploy",
      "--prebuilt",
      "--mode",
      deployment,
      "--tag",
      commitHere(),
    ],
    { cwd: SITE, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }
  );
  console.log(output);
};

/** `<deployment> [--take <address>]...`, the same for every command. */
export const readArguments = () => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { take: { default: [], multiple: true, type: "string" } },
  });
  return { deployment: deploymentCalled(positionals[0]), take: values.take };
};

if (import.meta.main) {
  const { deployment, take } = readArguments();
  upload(deployment, take);
}
