import { TooManyAttempts, Unauthenticated } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { whyNot } from "#failure";
import { NoteStore } from "#notes/note-store";
import { Server } from "#server";
import { text } from "#text";
import { askServer, eraseOwner, ThisBrowser } from "#this-browser";

const problemOf = (error: unknown) => {
  if (error instanceof Unauthenticated) {
    return text.deleteAccountSignIn;
  }
  return error instanceof TooManyAttempts
    ? `${text.nothingDeleted} ${whyNot(error)}`
    : text.deleteAccountFailed;
};

/**
 * Deletes the account of this page's owner with everything in it, here and on
 * the server.
 */
export class DeleteAccountNow extends Command.Service<DeleteAccountNow>()(
  "browsers/DeleteAccountNow",
  {
    /**
     * What went wrong, in words. `null` once the browser is on its way to the
     * first screen.
     */
    success: Schema.NullOr(Schema.String),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const store = yield* NoteStore;
      const { owner } = yield* ThisBrowser;
      const { api } = yield* Server;
      /** The answer can get lost although the account is gone. */
      const isGone = askServer.pipe(
        Effect.map(
          (current) =>
            // Somebody else's account may have ended here.
            current.owner === owner &&
            current.status._tag === "Ended" &&
            current.status.accountDeleted === true
        ),
        Effect.orElseSucceed(() => false)
      );
      return () =>
        api.account.delete().pipe(
          Effect.timeout("20 seconds"),
          Effect.as(null),
          Effect.catch((error) =>
            Effect.map(isGone, (gone) => (gone ? null : problemOf(error)))
          ),
          Effect.tap((problem) =>
            problem === null
              ? Effect.promise(store.flush).pipe(
                  Effect.andThen(eraseOwner(owner)),
                  // The server says there why nothing is left.
                  Effect.andThen(Effect.sync(() => location.replace("/")))
                )
              : Effect.void
          )
        );
    })
  );
}
