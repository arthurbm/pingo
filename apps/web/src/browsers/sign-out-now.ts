import { LoginApi } from "@pingo/domain";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command } from "effect/ui";
import { NoteStore } from "#notes/note-store";
import { NoteSync } from "#notes/note-sync";
import { forgetOwner } from "#this-browser";

/** Ends this browser's login and its access. */
export class SignOutNow extends Command.Service<SignOutNow>()(
  "browsers/SignOutNow",
  {
    /** `leaving` once the browser is on its way to the first screen. */
    success: Schema.Literals(["leaving", "failed"]),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const store = yield* NoteStore;
      const sync = yield* NoteSync;
      const { login } = yield* HttpApiClient.make(LoginApi, {
        baseUrl: location.origin,
      });
      return () =>
        sync.finishThrowing.pipe(
          Effect.andThen(login.end()),
          Effect.timeout("15 seconds"),
          Effect.andThen(Effect.promise(store.flush)),
          Effect.andThen(forgetOwner),
          Effect.andThen(
            Effect.sync(() => {
              sync.abandon();
              location.replace("/");
              return "leaving" as const;
            })
          ),
          Effect.catch(() => Effect.succeed("failed" as const))
        );
    })
  ).pipe(Layer.provide(FetchHttpClient.layer));
}
