import { expect, it } from "vitest";
import type { LastPlace } from "#notes/last-place";
import { openingOf, returnTo } from "#notes/last-place";

const MINUTE = 60_000;
const ID = "3f6c1f0e-0d3c-4a2e-9d55-0a51e4f0a001";
const EDIT = `/notes/${ID}/edit`;
const READ = `/notes/${ID}`;

const place = (kind: LastPlace["kind"]): LastPlace => ({
  caret: undefined,
  id: ID,
  kind,
  seenAt: 0,
});
const after = (minutes: number, onPhone = true) => ({
  now: minutes * MINUTE,
  onPhone,
});

it.each([
  // On a phone, 15 minutes start a new private note, whoever sees the old one.
  ["capture", 14, "phone", "resume", "ask"],
  ["capture", 15, "phone", "fresh", "fresh"],
  ["edit", 14, "phone", "resume", "ask"],
  ["edit", 15, "phone", "fresh", "fresh"],
  // Reading publishes nothing.
  ["read", 15, "phone", "resume", "resume"],
  // A computer never starts over, but it asks just the same.
  ["capture", 600, "computer", "resume", "ask"],
  ["edit", 600, "computer", "resume", "ask"],
  ["read", 600, "computer", "resume", "resume"],
] as const)(
  "back to %s after %i minutes on a %s: %s, or %s if work sees it",
  (kind, minutes, device, ifPrivate, ifVisible) => {
    const when = after(minutes, device === "phone");
    expect(returnTo(place(kind), when, false)).toBe(ifPrivate);
    expect(returnTo(place(kind), when, true)).toBe(ifVisible);
  }
);

it("opens where the person was", () => {
  expect(openingOf(place("capture"), "/", after(14))).toEqual({
    captureId: ID,
    path: "/",
  });
  expect(openingOf(place("edit"), "/", after(14)).path).toBe(EDIT);
  expect(openingOf(place("read"), "/", after(600)).path).toBe(READ);
  // An address the person asked for wins.
  expect(openingOf(place("edit"), "/notes", after(14)).path).toBe("/notes");
  expect(openingOf(undefined, "/notes", after(0)).path).toBe("/notes");
});

it("opens a computer on every note, unless the address says otherwise", () => {
  for (const kind of ["capture", "edit", "read"] as const) {
    expect(openingOf(place(kind), "/", after(1, false)).path).toBe("/");
    expect(openingOf(place(kind), READ, after(1, false)).path).toBe(READ);
  }
});

it("opens in a new note after 15 minutes, except what was being read", () => {
  for (const kind of ["capture", "edit"] as const) {
    const { captureId, path } = openingOf(place(kind), EDIT, after(15));
    expect(path).toBe("/");
    expect(captureId).not.toBe(ID);
  }
  expect(openingOf(place("edit"), READ, after(15)).path).toBe(READ);
});

it("opens the request a phone scanned, however long it was away", () => {
  const request = "/allow/AAAAAAAAAAAAAAAAAAAAAA";
  for (const kind of ["capture", "edit", "read"] as const) {
    expect(openingOf(place(kind), request, after(600)).path).toBe(request);
  }
  // The note of before the absence is still over.
  expect(openingOf(place("capture"), request, after(600)).captureId).not.toBe(
    ID
  );
});
