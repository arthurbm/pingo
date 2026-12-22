import { LoginApi } from "@pingo/domain";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command } from "effect/ui";
import { EntryMessage } from "./entry-message.ts";

/** Finds which account is signed in, so nobody activates the wrong one. */
export class FindEmail extends Command.Service<FindEmail>()("entry/FindEmail", {
  success: EntryMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      HttpApiClient.make(LoginApi, { baseUrl: location.origin }),
      ({ login }) =>
        () =>
          login.current().pipe(
            Effect.map((person) => person?.email ?? null),
            Effect.orElseSucceed(() => null),
            Effect.map((email) => EntryMessage.FoundEmail({ email }))
          )
    )
  ).pipe(Layer.provide(FetchHttpClient.layer));
}
