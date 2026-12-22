import { LoginApi, PingoApi } from "@pingo/domain";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command, UiSchema } from "effect/ui";
import { forgetOwner } from "#this-browser";
import { EntryMessage } from "./entry-message.ts";

/** What a person can ask for on the way in. */
export const Step = UiSchema.TaggedEnum({
  Activate: {},
  ConfirmStored: { code: Schema.String },
  SignIn: {},
  SignOut: {},
});

/** Opens Pingo again, which decides once more what to show. */
export const reopen = Effect.sync(() => {
  location.replace("/");
  return EntryMessage.Leaving();
});

/** The one request the entry screens have in flight. */
export class AskServer extends Command.Service<AskServer>()("entry/AskServer", {
  args: { step: Step },
  success: EntryMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const options = { baseUrl: location.origin };
      const { login } = yield* HttpApiClient.make(LoginApi, options);
      const { browser } = yield* HttpApiClient.make(PingoApi, options);

      const take = Step.match({
        Activate: () =>
          browser.activate().pipe(
            Effect.map(({ recoveryCode }) =>
              EntryMessage.ReceivedCode({ code: recoveryCode })
            ),
            // Another browser was first, or the login ended meanwhile.
            Effect.catchTag(
              ["AlreadyActivated", "Unauthenticated"],
              () => reopen
            ),
            Effect.catch(() => Effect.succeed(EntryMessage.Failed()))
          ),
        ConfirmStored: ({ code }) =>
          browser.confirmRecoveryCode({ payload: { recoveryCode: code } }).pipe(
            Effect.andThen(reopen),
            Effect.catchTag(["Unapproved", "Unauthenticated"], () => reopen),
            Effect.catchTag("RecoveryCodeReplaced", () =>
              Effect.succeed(EntryMessage.ReplacedCode())
            ),
            Effect.catch(() => Effect.succeed(EntryMessage.Failed()))
          ),
        SignIn: () =>
          login.start().pipe(
            Effect.map(({ url }) => {
              location.assign(url);
              return EntryMessage.Leaving();
            }),
            Effect.catch(() => Effect.succeed(EntryMessage.Failed()))
          ),
        SignOut: () =>
          login.end().pipe(
            Effect.andThen(forgetOwner),
            Effect.andThen(reopen),
            Effect.catch(() => Effect.succeed(EntryMessage.Failed()))
          ),
      });

      return ({ step }) =>
        take(step).pipe(
          Effect.timeoutOrElse({
            duration: "20 seconds",
            orElse: () => Effect.succeed(EntryMessage.Failed()),
          })
        );
    })
  ).pipe(Layer.provide(FetchHttpClient.layer));
}
