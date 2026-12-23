import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import type { Html } from "effect/ui/html";
import { whyNot } from "#failure";
import { Server } from "#server";
import { text } from "#text";
import { BrowsersTag } from "./list-browsers.ts";

/** Ends the access of one other browser, or of all others with `null`. */
export class EndAccess extends Command.Service<EndAccess>()(
  "browsers/EndAccess",
  {
    args: { id: Schema.NullOr(Schema.String) },
    invalidates: () => [BrowsersTag],
    /** What went wrong, in words. `null` once it ended. */
    success: Schema.NullOr(Schema.String),
  }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      ({ api }) =>
        ({ id }) =>
          (id === null
            ? api.browsers.endOthers()
            : api.browsers.end({ params: { id } })
          ).pipe(
            Effect.timeout("15 seconds"),
            Effect.match({
              onFailure: whyNot,
              onSuccess: () => null,
            })
          )
    )
  );
}

/** Where Google shows who is signed in, and ends it. */
const GOOGLE_DEVICES = "https://myaccount.google.com/device-activity";

/**
 * Pingo cannot keep out a device that is still signed in at Google, so whoever
 * ends the access of one in other hands has to hear it.
 */
export const googleHint = <M>(h: Html.H<M>, words: string) =>
  h.p.class("mb-4 text-pretty text-[0.9375rem] leading-5.5").children(
    `${words} `,
    h.a
      .attrs({
        href: GOOGLE_DEVICES,
        rel: "noopener external",
        target: "_blank",
      })
      .class("font-semibold text-fg underline underline-offset-4")
      .children(text.googleDevices)
  );
