import { LoginApi, PingoApi } from "@pingo/domain";
import { Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command, UiSchema } from "effect/ui";
import { askServer, forgetOwner } from "#this-browser";
import { EntryMessage } from "./entry-message.ts";

/** What a person can ask for on the way in. */
export const Step = UiSchema.TaggedEnum({
  Activate: {},
  /** Asks the trusted browsers once more. */
  AskAgain: {},
  ConfirmStored: { code: Schema.String },
  Recover: { code: Schema.String },
  SendPin: { email: Schema.String },
  SignIn: {},
  SignInWithPin: { email: Schema.String, pin: Schema.String },
  SignOut: {},
});

/** Opens Pingo again, which decides once more what to show. */
export const reopen = Effect.sync(() => {
  location.replace("/");
  return EntryMessage.Leaving();
});

/**
 * The answer to a recovery never came. If it worked, the old code is spent and
 * the page has to open again to offer another.
 */
const afterLostAnswer: Effect.Effect<typeof EntryMessage.Type> = askServer.pipe(
  Effect.filterOrFail(({ status }) => status._tag === "Trusted"),
  Effect.andThen(reopen),
  Effect.orElseSucceed(() => EntryMessage.Failed())
);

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
        AskAgain: () =>
          browser.ask().pipe(
            Effect.andThen(reopen),
            Effect.catchTag("Unauthenticated", () => reopen),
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
        Recover: ({ code }) =>
          browser.recover({ payload: { recoveryCode: code } }).pipe(
            Effect.map(({ recoveryCode }) =>
              EntryMessage.Recovered({ code: recoveryCode })
            ),
            Effect.catchTag("Unauthenticated", () => reopen),
            Effect.catchTag("RecoveryCodeRefused", () =>
              Effect.succeed(EntryMessage.RefusedCode({ tooMany: false }))
            ),
            Effect.catchTag("TooManyAttempts", () =>
              Effect.succeed(EntryMessage.RefusedCode({ tooMany: true }))
            ),
            Effect.catch(() => afterLostAnswer)
          ),
        SendPin: ({ email }) =>
          login.sendPin({ payload: { email } }).pipe(
            Effect.as(EntryMessage.SentPin({ email })),
            Effect.catchTag("TooManyAttempts", () =>
              Effect.succeed(EntryMessage.RefusedPin({ tooMany: true }))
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
        SignInWithPin: ({ email, pin }) =>
          login.signInWithPin({ payload: { email, pin } }).pipe(
            Effect.andThen(reopen),
            Effect.catchTag("TooManyAttempts", () =>
              Effect.succeed(EntryMessage.RefusedPin({ tooMany: true }))
            ),
            Effect.catchTag("PinRefused", () =>
              Effect.succeed(EntryMessage.RefusedPin({ tooMany: false }))
            ),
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
