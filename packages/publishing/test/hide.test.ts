import { expect, test } from "vitest";
import { hide } from "../src/hide.ts";

const COMMIT = "c49b7bcb8fe2296582805468bf24fa29726c63bd";
const PART_OF_AN_ID = /[\da-f]{8}/iu;

test.each([
  ["an account", `/accounts/${"0a1b2c3d".repeat(4)}/workers`],
  ["a database", "apply 01234567-89ab-4cde-8f01-23456789abcd --dir"],
  ["a version", "Version ID: \u001B[1m01234567-89AB-4cde-8f01-23456789abcd"],
])("the ID of %s never reaches a log", (_, text) => {
  expect(hide(text)).toContain("<id>");
  expect(hide(text)).not.toMatch(PART_OF_AN_ID);
});

test("neither does an email address", () => {
  expect(hide("Logged in as ana.b+x@mail.example.com.")).toBe(
    "Logged in as <email>."
  );
});

test("the commit and the version of a package stay readable", () => {
  const text = `from ${COMMIT}, with cf@1.2.0`;
  expect(hide(text)).toBe(text);
});
