import { SIGN_IN_PATH } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { bookOf, LiveNotes } from "../notes/live-notes.ts";
import { NoteSync } from "../notes/note-sync.ts";
import { entryText as text } from "./entry-text.ts";

const SignInMessage = UiSchema.TaggedEnum({ Clicked: {} });

/** Signs in here if the device has all the text, and in another window if not. */
class SignInAgain extends Command.Service<SignInAgain>()(
  "entry/SignInAgain",
  {}
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) => () =>
        Effect.map(sync.keepAll, (kept) => {
          if (kept) {
            location.assign(SIGN_IN_PATH);
          } else {
            window.open(SIGN_IN_PATH, "_blank", "noopener");
          }
        })
    )
  );
}

/**
 * Asks for a new login while the notes stay on screen. When this window has the
 * only copy of some text, the login happens in another one, so nothing is lost.
 */
export const SignInNotice = Html.component({
  message: SignInMessage,
  model: Schema.Null,
  name: "SignInNotice",
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => null,
    update: { Clicked: ($) => $.run(SignInAgain.make()) },
    view: (h) => {
      const book = bookOf(h.queries.book);
      return h.div.attr("role", "status").children(
        book?.connection === "signedOut" &&
          h.div
            .class(
              "flex items-center gap-3 border-line border-b bg-panel py-1.5 pr-2 pl-5.5 text-[0.9375rem] text-notice leading-5.5 md:pl-6"
            )
            .children(
              h.p
                .class("min-w-0 flex-1 text-pretty")
                .children(text.signInExpired),
              h.a
                .attrs({
                  href: SIGN_IN_PATH,
                  // The router leaves this address to the browser.
                  rel: "external",
                  target: book.device === "kept" ? undefined : "_blank",
                })
                // `kept` may be about to change, so the click makes sure.
                .on(
                  "click",
                  () =>
                    book.device === "kept"
                      ? SignInMessage.Clicked()
                      : undefined,
                  { preventDefault: true }
                )
                .class(
                  "press flex min-h-11 flex-none items-center rounded-xl bg-control px-4 font-semibold text-fg"
                )
                .children(text.signInAgain)
            )
      );
    },
  })
  .pipe(Component.provide([LiveNotes.layer, SignInAgain.layer]));
