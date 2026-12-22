import { LoginApi } from "@pingo/domain";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command } from "effect/ui";
import { EntryMessage } from "./entry-message.ts";

/** Opens Pingo again, which decides once more what to show. */
export const reopen = Effect.sync(() => {
  location.replace("/");
  return EntryMessage.Leaving();
});

/** Goes to Google, and from there to the request a phone scanned, if any. */
export class SignIn extends Command.Service<SignIn>()("entry/SignIn", {
  args: { request: Schema.NullOr(Schema.String) },
  success: EntryMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      HttpApiClient.make(LoginApi, { baseUrl: location.origin }),
      ({ login }) =>
        ({ request }) =>
          login.start({ payload: request === null ? {} : { request } }).pipe(
            Effect.timeout("20 seconds"),
            Effect.map(({ url }) => {
              location.assign(url);
              return EntryMessage.Leaving();
            }),
            Effect.catch((error) =>
              Effect.succeed(
                EntryMessage.Failed({
                  seconds:
                    error._tag === "TooManyAttempts" ? error.seconds : null,
                })
              )
            )
          )
    )
  ).pipe(Layer.provide(FetchHttpClient.layer));
}
