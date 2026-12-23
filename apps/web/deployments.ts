/** The zone in the operator's Cloudflare account. Deploy your own copy by changing it. */
const DOMAIN = "pingonotes.com";

interface Settings {
  readonly app: string;
  readonly database: string;
  readonly domains: string[];
  /**
   * How many accounts there may be. Somebody new then reads that Pingo is full,
   * and whoever has an account notices nothing. Without it there is no limit.
   */
  readonly maxAccounts?: number;
  readonly name: string;
  /**
   * Ends every work access given before this moment, of everyone. Set it to the
   * present before restoring a backup, which can bring back an access that its
   * owner ended. It stays here, or the older ones would be good again. See
   * docs/backup.md. Such as "2027-01-31T12:00:00Z".
   */
  readonly workAccessSince?: string;
}

/**
 * The two deployments, by `cf` mode. Each is a separate Worker with its own
 * domain, Durable Objects, identity database and secrets.
 */
export const deployments = {
  development: {
    app: `dev.${DOMAIN}`,
    database: "pingo-identity-dev",
    domains: [`dev.${DOMAIN}`],
    name: "pingo-dev",
  },
  production: {
    app: `app.${DOMAIN}`,
    database: "pingo-identity",
    // The root of the domain belongs to the landing page, a Worker of its own.
    domains: [`app.${DOMAIN}`],
    name: "pingo",
  },
} satisfies Record<string, Settings> as Record<
  "development" | "production",
  Settings
>;

export type Deployment = keyof typeof deployments;

export const isDeployment = (name: string | undefined): name is Deployment =>
  name !== undefined && Object.hasOwn(deployments, name);
