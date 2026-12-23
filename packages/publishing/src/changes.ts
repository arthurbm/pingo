type Name = "app" | "site";

/** What a run finds when its turn comes. */
export interface Situation {
  /** The switch of docs/publish.md. It only matters in production. */
  readonly appIsOn: boolean;
  readonly commit: string;
  readonly environment: "development" | "production";
  /** Whether one of them has something new since a commit. */
  readonly isAffected: (name: Name, base: string) => boolean;
  /** Whether a commit is the other one or is in its past. */
  readonly isBefore: (commit: string, other: string) => boolean;
  /** The last commit of this branch whose whole run worked. */
  readonly lastGreen?: string | undefined;
  readonly manual: boolean;
  /** The last commit that each was published from, and proved to be online. */
  readonly published: { readonly [name in Name]?: string | undefined };
  /** Where the branch is now, which may be ahead of this run. */
  readonly tip: string;
}

interface Decision {
  readonly app: boolean;
  /** The checks cover everything since all of these. None: check everything. */
  readonly from: readonly string[];
  /** For whoever reads the run. */
  readonly notes: readonly string[];
  readonly site: boolean;
}

const NAMES = { app: "app", site: "landing page" } as const;

/**
 * What to publish, by what each one last published. The last run that worked is
 * not enough: one that left the app on hold also worked.
 */
export const decide = ({
  appIsOn,
  commit,
  environment,
  isAffected,
  isBefore,
  lastGreen,
  manual,
  published,
  tip,
}: Situation): Decision => {
  const hasNews = (name: Name): readonly [boolean, string] => {
    const last = published[name];
    if (name === "app" && environment === "production" && !appIsOn) {
      return [
        false,
        "is on hold in production, so it was not published. docs/publish.md says how to turn it on.",
      ];
    }
    if (!last) {
      return [true, "goes out for the first time from GitHub."];
    }
    if (commit !== tip && commit !== last && isBefore(commit, last)) {
      return [false, "is online from a later commit, so this run leaves it."];
    }
    if (manual) {
      return [true, "goes out because somebody asked for it."];
    }
    if (!isBefore(last, commit)) {
      return [true, "goes out again, because the branch was rewritten."];
    }
    return isAffected(name, last)
      ? [true, "changed, so it goes out."]
      : [false, "did not change."];
  };

  const [app, aboutApp] = hasNews("app");
  const [site, aboutSite] = hasNews("site");
  const from = [
    lastGreen,
    ...(app ? [published.app] : []),
    ...(site ? [published.site] : []),
  ];
  const isKnown = (base?: string): base is string =>
    base !== undefined && isBefore(base, commit);
  return {
    app,
    from:
      !manual && from.every(isKnown) ? [...new Set(from.filter(isKnown))] : [],
    notes: [`The ${NAMES.app} ${aboutApp}`, `The ${NAMES.site} ${aboutSite}`],
    site,
  };
};
