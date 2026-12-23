import type { Cf } from "./cf.ts";

export interface Worker {
  readonly name: string;
  readonly references: {
    readonly domains?: readonly { readonly hostname: string }[];
  };
}

/** What is about to be published. */
interface Publication {
  readonly deployment: string;
  readonly domains: readonly string[];
  /** The Worker. */
  readonly name: string;
}

/**
 * Why this publication must stop, if it must. An address goes to another
 * Worker only when its name was typed, on a computer and in GitHub alike.
 * One that no Worker has may still have a DNS record, which would be replaced.
 */
export const refusalOf = (
  { deployment, domains, name }: Publication,
  workers: readonly Worker[],
  take: readonly string[]
): string | undefined => {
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

export const listWorkers = (cf: Cf, page = 1): readonly Worker[] => {
  const workers = cf.ask<readonly Worker[]>(
    "workers",
    "list",
    `--per-page=${PAGE}`,
    `--page=${page}`
  );
  return workers.length < PAGE
    ? workers
    : [...workers, ...listWorkers(cf, page + 1)];
};
