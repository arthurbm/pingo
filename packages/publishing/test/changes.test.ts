import { expect, test } from "vitest";
import type { Situation } from "../src/changes.ts";
import { decide } from "../src/changes.ts";

/** `main`, oldest first. Each commit says what it changed. */
const HISTORY = [
  { commit: "a1", packages: ["app", "site"] },
  { commit: "b2", packages: ["app"] },
  { commit: "c3", packages: ["site"] },
  { commit: "d4", packages: [] },
];
const at = (commit: string) =>
  HISTORY.findIndex((entry) => entry.commit === commit);

/** Both were published from the last commit but one, and nothing went wrong. */
const calm: Situation = {
  appIsOn: true,
  commit: "d4",
  environment: "production",
  isAffected: (name, base, head) =>
    HISTORY.slice(at(base) + 1, at(head) + 1).some(({ packages }) =>
      packages.includes(name)
    ),
  isBefore: (one, other) => at(one) >= 0 && at(one) <= at(other),
  lastGreen: "c3",
  manual: false,
  published: { app: "c3", site: "c3" },
  tip: "d4",
};

const decided = (change: Partial<Situation>) => {
  const { app, from, site } = decide({ ...calm, ...change });
  return { app, from, site };
};

test("a change that touches neither publishes nothing", () => {
  expect(decided({})).toEqual({ app: false, from: ["c3"], site: false });
});

test("only what changed is published", () => {
  expect(decided({ published: { app: "b2", site: "b2" } })).toMatchObject({
    app: false,
    site: true,
  });
});

test("a change that failed before is still there, and is checked again", () => {
  // The app of b2 broke. The run of c3 was green, because it published nothing.
  expect(decided({ published: { app: "a1", site: "c3" } })).toEqual({
    app: true,
    from: ["c3", "a1"],
    site: false,
  });
});

test("what a pull request passed is not checked again, unless more goes out", () => {
  const checks = (change: Partial<Situation>) =>
    decide({
      ...calm,
      checkedOnto: "b2",
      commit: "c3",
      lastGreen: "b2",
      published: { app: "b2", site: "a1" },
      tip: "c3",
      ...change,
    }).check;
  expect(checks({})).toBe(false);
  expect(checks({ checkedOnto: undefined })).toBe(true);
  expect(checks({ manual: true })).toBe(true);
  // The run of b2 failed, so its app goes out with c3.
  expect(
    checks({ lastGreen: "a1", published: { app: "a1", site: "a1" } })
  ).toBe(true);
  // It was green, but its app was on hold.
  expect(checks({ published: { app: "a1", site: "a1" } })).toBe(true);
});

test("the first publication and a run by hand check and publish everything", () => {
  const everything = { app: true, from: [], site: true };
  expect(decided({ manual: true })).toEqual(everything);
  expect(decided({ published: {} })).toEqual(everything);
});

test("while production is on hold, the page is published and the app is not", () => {
  const onHold = { appIsOn: false, published: { site: "b2" } };
  const { app, from, notes, site } = decide({ ...calm, ...onHold });
  expect({ app, from, site }).toEqual({
    app: false,
    from: ["c3", "b2"],
    site: true,
  });
  expect(notes.join("\n")).toContain("The app is on hold in production");
  // Not even by hand.
  expect(decided({ ...onHold, manual: true })).toMatchObject({ app: false });
});

test("what changed during the hold goes out with the first push after it", () => {
  expect(decided({ published: { site: "c3" } })).toEqual({
    app: true,
    from: [],
    site: false,
  });
});

test("development has no hold", () => {
  expect(
    decided({
      appIsOn: false,
      environment: "development",
      published: { app: "a1", site: "c3" },
    })
  ).toMatchObject({ app: true });
});

test("a late run does not bring an old version back", () => {
  expect(decided({ commit: "b2", manual: true })).toMatchObject({
    app: false,
    site: false,
  });
});

test("a branch that was taken back or rewritten is published as it is now", () => {
  const everything = { app: true, from: [], site: true };
  expect(decided({ commit: "b2", tip: "b2" })).toEqual(everything);
  expect(decided({ published: { app: "gone", site: "gone" } })).toEqual(
    everything
  );
});
