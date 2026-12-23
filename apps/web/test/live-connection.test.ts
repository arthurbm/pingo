import { Effect, Fiber, Layer, Scheduler, Stream } from "effect";
import { TestClock } from "effect/testing";
import { expect, it, vi } from "vitest";
import type { NoteEvent } from "#server";
import { Server } from "#server";
import { ThisBrowser } from "#this-browser";

const snapshot = JSON.stringify({
  _tag: "Snapshot",
  collections: [],
  notes: [],
  arrivals: [],
});
/** Lets the page do whatever else waits. */
const turn = () => Effect.runPromise(Effect.yieldNow);

/** A connection that opens, or fails to, after some turns of the page. */
const connection = (outcome: "fails" | "opens", turns: number) =>
  class extends EventTarget {
    readyState = 0;
    constructor() {
      super();
      this.settle();
    }
    async settle() {
      for (let passed = 0; passed < turns; passed += 1) {
        // biome-ignore lint/performance/noAwaitInLoops: One turn after another.
        await turn();
      }
      if (outcome === "fails") {
        this.readyState = 3;
        this.dispatchEvent(new Event("error"));
        this.dispatchEvent(new Event("close"));
      } else {
        this.readyState = 1;
        this.dispatchEvent(new Event("open"));
        this.dispatchEvent(new MessageEvent("message", { data: snapshot }));
      }
    }
    close() {
      this.readyState = 3;
    }
  };

/** What a page too busy to run two steps in one turn hears of the server. */
const hear = (WebSocket: ReturnType<typeof connection>) => {
  vi.stubGlobal("WebSocket", WebSocket);
  const heard: (NoteEvent["_tag"] | "lost")[] = [];
  return Effect.gen(function* () {
    const { live } = yield* Server;
    const listening = yield* live({
      connecting: Effect.void,
      lost: Effect.sync(() => heard.push("lost")),
    }).pipe(
      Stream.runForEach(({ _tag }) => Effect.sync(() => heard.push(_tag))),
      Effect.provideService(Scheduler.MaxOpsBeforeYield, 1),
      Effect.forkScoped
    );
    // The time stands still, so nothing here comes from giving up.
    for (let passed = 0; passed < 400 && heard.length === 0; passed += 1) {
      yield* Effect.promise(turn);
    }
    yield* Fiber.interrupt(listening);
    return heard;
  }).pipe(
    Effect.provide(
      Server.layer.pipe(
        Layer.provide(
          Layer.succeed(ThisBrowser, {
            checkSignIn: Effect.succeed("current" as const),
            owner: "ana",
            personal: true,
          })
        )
      )
    ),
    Effect.provide(TestClock.layer()),
    Effect.scoped,
    Effect.runPromise
  );
};

/**
 * Every moment in which the answer can come while the page connects. No browser
 * answers in the same turn.
 */
const moments = Array.from({ length: 60 }, (_, index) => index + 1);

it("hears at once that there is no connection, however slow the page", async () => {
  for (const turns of moments) {
    // biome-ignore lint/performance/noAwaitInLoops: They share one global.
    const heard = await hear(connection("fails", turns));
    expect(heard, `after ${turns} turns`).toEqual(["lost"]);
  }
});

it("hears the notes at once, however slow the page", async () => {
  for (const turns of moments) {
    // biome-ignore lint/performance/noAwaitInLoops: They share one global.
    const heard = await hear(connection("opens", turns));
    expect(heard, `after ${turns} turns`).toEqual(["Snapshot"]);
  }
});
