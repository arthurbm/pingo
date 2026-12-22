import { Effect, Schema } from "effect";
import { Command } from "effect/ui";
import { whyNot } from "#failure";
import { NoteStore } from "#notes/note-store";
import { NoteSync } from "#notes/note-sync";
import { Server } from "#server";
import { forgetOwner, ThisBrowser } from "#this-browser";

/** Ends this browser's login and its access, if they are of this page's owner. */
export class SignOutNow extends Command.Service<SignOutNow>()(
  "browsers/SignOutNow",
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
      const { login } = yield* Server;
      const sync = yield* NoteSync;
      return () =>
        sync.finishThrowing.pipe(
          Effect.andThen(login.end()),
          Effect.timeout("15 seconds"),
          // Somebody else is signed in here by now. They stay in, and only what
          // this page has goes.
          Effect.catchTag("Unauthenticated", () => Effect.void),
          Effect.andThen(Effect.promise(store.flush)),
          Effect.andThen(forgetOwner(owner)),
          Effect.andThen(
            Effect.sync(() => {
              sync.abandon();
              location.replace("/");
            })
          ),
          Effect.as(null),
          Effect.catch((error) => Effect.succeed(whyNot(error)))
        );
    })
  );
}
