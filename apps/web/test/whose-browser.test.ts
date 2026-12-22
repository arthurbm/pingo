import type { CurrentBrowser } from "@pingo/domain";
import { TooManyAttempts } from "@pingo/domain";
import { Effect } from "effect";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { scannedRequest, screenFor } from "#entry/entry";
import { identifyBrowser } from "#this-browser";

const MARKER = "pingo-personal-owner";
const reload = vi.fn();

beforeEach(() => {
  localStorage.setItem(MARKER, "ana");
  reload.mockClear();
  Object.assign(location, { reload });
  vi.stubGlobal("indexedDB", { databases: () => Promise.resolve([]) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.removeItem(MARKER);
});

const answer = (body: object, status = 200) => {
  const fetch = vi.fn(() => Promise.resolve(Response.json(body, { status })));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const ended = (owner: string): CurrentBrowser => ({
  owner,
  personal: false,
  restricted: false,
  status: { _tag: "Ended", accountDeleted: true },
});
const open = () => Effect.runPromise(identifyBrowser({ signingIn: false }));

it("forgets its owner once they ended its access", async () => {
  answer(ended("ana"));
  await open();
  await vi.waitFor(() => expect(reload).toHaveBeenCalled());
  expect(localStorage.getItem(MARKER)).toBeNull();
});

it("stays with its owner when the end is of somebody who used it before", async () => {
  const fetch = answer(ended("bruno"));
  const browser = await open();
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());

  expect(await Effect.runPromise(browser.checkSignIn)).toBe("expired");
  expect(browser.owner).toBe("ana");
  expect(localStorage.getItem(MARKER)).toBe("ana");
  expect(reload).not.toHaveBeenCalled();

  // Nor does it say that her account is gone when she signs in again.
  const barrier = await Effect.runPromise(
    Effect.flip(identifyBrowser({ signingIn: true }))
  );
  expect(barrier.closed._tag).toBe("SignedOut");
  expect(localStorage.getItem(MARKER)).toBe("ana");
});

it("tells a limit apart from a lost connection", async () => {
  const fetch = answer(new TooManyAttempts({ seconds: 60 }), 429);
  const browser = await open();
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(await Effect.runPromise(browser.checkSignIn)).toBe("limited");
});

it("takes only the ID of a request from the address", () => {
  const id = "abcdefghijklmnopqrst_-";
  const at = (path: string) => scannedRequest(new URL(path, location.href));
  expect(at(`/allow/${id}`)).toBe(id);
  expect(at(`/sign-in?request=${id}`)).toBe(id);
  expect(at("/sign-in?request=../../elsewhere")).toBeNull();
  expect(at("/allow/short")).toBeNull();
});

it("lets a computer whose personal access ended ask for work", () => {
  const barrier = { closed: ended("ana").status, restricted: false };
  expect(screenFor(barrier, null)._tag).toBe("Deleted");
  location.pathname = "/work";
  expect(screenFor(barrier, null)._tag).toBe("Work");
  location.pathname = "/";
});
