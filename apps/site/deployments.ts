import { DOMAIN } from "./domain.ts";

/** The two deployments, by `cf` mode. The page stores nothing in either. */
export const deployments = {
  development: { domains: [`site-dev.${DOMAIN}`], name: "pingo-site-dev" },
  production: { domains: [DOMAIN, `www.${DOMAIN}`], name: "pingo-site" },
};

export type Deployment = keyof typeof deployments;
