import { SIGN_IN_PATH } from "@pingo/domain";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { LiveNotes } from "../notes/live-notes.ts";
import { entryText as text } from "./entry-text.ts";

/**
 * Asks for a new login while the notes stay on screen. It opens another window,
 * so text that could not be saved yet is still here when the login is back.
 */
export const SignInNotice = Html.component({
  message: Schema.Never,
  model: Schema.Null,
  name: "SignInNotice",
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => {
      const expired = AsyncResult.match(h.queries.book, {
        onFailure: () => false,
        onInitial: () => false,
        onSuccess: ({ value }) => value.connection === "signedOut",
      });
      return h.div
        .attr("role", "status")
        .children(
          expired &&
            h.div
              .class(
                "flex items-center gap-3 border-line border-b bg-panel py-1.5 pr-2 pl-5.5 text-[0.9375rem] text-notice leading-5.5 md:pl-6"
              )
              .children(
                h.p
                  .class("min-w-0 flex-1 text-pretty")
                  .children(text.signInExpired),
                h.a
                  .attrs({ href: SIGN_IN_PATH, target: "_blank" })
                  .class(
                    "flex min-h-11 flex-none items-center rounded-xl bg-control px-4 font-semibold text-fg"
                  )
                  .children(text.signInAgain)
              )
        );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
