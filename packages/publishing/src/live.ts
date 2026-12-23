export type Fetch = (address: string, init: RequestInit) => Promise<Response>;

/** No answer at all: no address, no certificate or no time left. */
class Unreachable extends Error {
  constructor(host: string, options: { readonly cause: unknown }) {
    const { cause, name } = options.cause as Error;
    const { code = name } = (cause ?? {}) as { readonly code?: string };
    super(`${host} could not be reached (${code})`, options);
  }
}

/**
 * Collects what is wrong with what is online. A host out of reach is one
 * problem, however many of its pages were asked for.
 */
export const reach = (fetch: Fetch) => {
  const problems = new Set<string>();
  return {
    get: async (address: string, init: RequestInit = {}) => {
      try {
        const response = await fetch(address, {
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
          ...init,
        });
        const { headers, status } = response;
        return { headers, status, text: await response.text() };
      } catch (error) {
        throw new Unreachable(new URL(address).host, { cause: error });
      }
    },
    isRight: (condition: boolean, problem: string) => {
      if (!condition) {
        problems.add(problem);
      }
    },
    /** Waits for every check, and answers with everything they found. */
    wait: async (checks: readonly Promise<void>[]) => {
      for (const result of await Promise.allSettled(checks)) {
        if (result.status === "rejected") {
          if (!(result.reason instanceof Unreachable)) {
            throw result.reason;
          }
          problems.add(result.reason.message);
        }
      }
      // In one order, whichever answer came first.
      return [...problems].sort();
    },
  };
};

const PAUSE = 5000;

/**
 * Checks again until nothing is wrong or the time is over, and answers with
 * what is still wrong. What was wrong on the way is said too, so that a version
 * that only works now and then does not look like one that took a moment.
 */
export const untilFine = async (
  check: () => Promise<readonly string[]>,
  seconds = 60
) => {
  const end = Date.now() + seconds * 1000;
  let problems = await check();
  let said = "";
  while (problems.length > 0 && Date.now() < end) {
    const now = problems.map((problem) => `- ${problem}`).join("\n");
    if (now !== said) {
      console.log(`Not yet:\n${now}`);
      said = now;
    }
    // biome-ignore lint/performance/noAwaitInLoops: one try after the other.
    await new Promise((resolve) => setTimeout(resolve, PAUSE));
    problems = await check();
  }
  return problems;
};
