import { expect, test, vi } from "vitest";
import { untilFine } from "../src/index.ts";

test("a new version may take a moment to be everywhere", async () => {
  vi.useFakeTimers();
  let left = 3;
  const result = untilFine(() => {
    left -= 1;
    return Promise.resolve(left > 0 ? ["not yet"] : []);
  });
  await vi.runAllTimersAsync();
  expect(await result).toEqual([]);
  vi.useRealTimers();
});

test("it gives up after a minute and says what is wrong", async () => {
  vi.useFakeTimers();
  const start = Date.now();
  const result = untilFine(() => Promise.resolve(["still wrong"]));
  await vi.runAllTimersAsync();
  expect(await result).toEqual(["still wrong"]);
  expect(Date.now() - start).toBe(60_000);
  vi.useRealTimers();
});
