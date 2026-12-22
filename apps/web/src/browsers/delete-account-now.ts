import { PingoApi } from "@pingo/domain";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command } from "effect/ui";
import { NoteStore } from "#notes/note-store";
import { askServer, eraseOwner, ThisBrowser } from "#this-browser";

/** Deletes the account with everything in it, here and on the server. */
export class DeleteAccountNow extends Command.Service<DeleteAccountNow>()(
  "browsers/DeleteAccountNow",
  {
    /** `leaving` once the browser is on its way to the first screen. */
    success: Schema.Literals(["leaving", "failed"]),
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const store = yield* NoteStore;
      const { owner } = yield* ThisBrowser;
      const { account } = yield* HttpApiClient.make(PingoApi, {
        baseUrl: location.origin,
      });
      /** The answer can get lost although the account is gone. */
      const isGone = Effect.map(
        askServer,
        ({ status }) =>
          status._tag === "Ended" && status.accountDeleted === true
      );
      return () =>
        account.delete().pipe(
          Effect.timeout("20 seconds"),
          Effect.as(true),
          Effect.catch(() => isGone),
          Effect.flatMap((gone) =>
            gone
              ? Effect.promise(store.flush).pipe(
                  Effect.andThen(eraseOwner(owner)),
                  Effect.andThen(
                    Effect.sync(() => {
                      // The server says there why nothing is left.
                      location.replace("/");
                      return "leaving" as const;
                    })
                  )
                )
              : Effect.succeed("failed" as const)
          ),
          Effect.catch(() => Effect.succeed("failed" as const))
        );
    })
  ).pipe(Layer.provide(FetchHttpClient.layer));
}
