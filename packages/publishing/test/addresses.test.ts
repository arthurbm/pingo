import { expect, test } from "vitest";
import { refusalOf } from "../src/index.ts";

const production = {
  deployment: "production",
  domains: ["pingonotes.com", "www.pingonotes.com"],
  name: "pingo-site",
};

const worker = (name: string, ...domains: readonly string[]) => ({
  name,
  references: { domains: domains.map((hostname) => ({ hostname })) },
});

const development = {
  deployment: "development",
  domains: ["site-dev.pingonotes.com"],
  name: "pingo-site-dev",
};

const before = [
  worker("pingo", "app.pingonotes.com", "pingonotes.com"),
  worker("pingo-dev", "dev.pingonotes.com"),
];

test("an address that another Worker has is not taken without saying so", () => {
  const refusal = refusalOf(production, before, ["www.pingonotes.com"]);
  expect(refusal).toContain("pingonotes.com is on pingo.");
  // Ready to copy, with what was already typed.
  expect(refusal).toContain("--take www.pingonotes.com --take pingonotes.com");
});

test("an address that no Worker has may still be somewhere else", () => {
  const refusal = refusalOf(production, before, ["pingonotes.com"]);
  expect(refusal).toContain("www.pingonotes.com is on no Worker.");
  expect(refusal).toContain("--take www.pingonotes.com");
});

test("naming every address allows the move", () => {
  expect(
    refusalOf(production, before, ["pingonotes.com", "www.pingonotes.com"])
  ).toBeUndefined();
});

test("a later publication, as from GitHub, needs no flag", () => {
  const after = [
    worker("pingo", "app.pingonotes.com"),
    worker("pingo-site", "pingonotes.com", "www.pingonotes.com"),
  ];
  expect(refusalOf(production, after, [])).toBeUndefined();
  // It does not take the address back after a way back either.
  const back = [
    worker("pingo", "app.pingonotes.com", "pingonotes.com"),
    worker("pingo-site", "www.pingonotes.com"),
  ];
  expect(refusalOf(production, back, [])).toContain("on pingo.");
});

test("an address of another deployment cannot be taken", () => {
  expect(refusalOf(development, before, ["pingonotes.com"])).toContain(
    "development does not use pingonotes.com"
  );
});
