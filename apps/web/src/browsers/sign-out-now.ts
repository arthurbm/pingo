import { LoginApi } from "@pingo/domain";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command } from "effect/ui";
import { NoteStore } from "#notes/note-store";
import { forgetOwner } from "#this-browser";

/** Ends this browser's login. Its access waits for the same owner. */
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
      const { login } = yield* HttpApiClient.make(LoginApi, {
        baseUrl: location.origin,
      });
      return () =>
        login.end().pipe(
          Effect.timeout("15 seconds"),
          Effect.andThen(Effect.promise(store.flush)),
          Effect.andThen(forgetOwner),
          Effect.andThen(
            Effect.sync(() => {
              location.replace("/");
              return "leaving" as const;
            })
          ),
          Effect.catch(() => Effect.succeed("failed" as const))
        );
    })
  ).pipe(Layer.provide(FetchHttpClient.layer));
}
