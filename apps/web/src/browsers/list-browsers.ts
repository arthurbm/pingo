import type { BrowserDescription } from "@pingo/domain";
import { ApprovedBrowser } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Query } from "effect/ui";
import { Server } from "#server";
import { text } from "#text";

/** Invalidated by whatever changes who has access. */
export const BrowsersTag = Query.Tag("browsers");

/** Every browser that can reach the owner's **Notes**. */
export class ListBrowsers extends Query.Service<ListBrowsers>()(
  "browsers/ListBrowsers",
  {
    error: Schema.Literals(["Failed", "Limited"]),
    // While someone looks, who is connected stays true.
    refetchInterval: "15 seconds",
    staleTime: 0,
    success: Schema.Array(ApprovedBrowser),
    tags: [BrowsersTag],
  }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      ({ api }) =>
        () =>
          api.browsers.list().pipe(
            Effect.timeout("10 seconds"),
            Effect.mapError(({ _tag }) =>
              _tag === "TooManyAttempts" ? "Limited" : "Failed"
            )
          )
    )
  );
}

/** A browser in the words of its owner's language. */
export const nameOf = ({ name, system }: BrowserDescription) =>
  name !== null && system !== null
    ? text.browserOn(name, system)
    : (name ?? system ?? text.unknownBrowser);
