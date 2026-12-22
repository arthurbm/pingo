import { INVITATION_REQUIRED, LoginApi, PingoApi } from "@pingo/domain";
import { Context, Effect, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { PingoFace } from "#pingo";
import type { Closed } from "#this-browser";
import { forgetOwner } from "#this-browser";
import { entryText as text } from "./entry-text.ts";

/** What the person sees between opening Pingo and reaching their notes. */
const Screen = UiSchema.TaggedEnum({
  /** The first browser may be activated here. */
  Activation: {},
  Approval: {},
  /** The only time the code is visible. */
  Code: { code: Schema.String },
  /** The browser is trusted, but its code was never confirmed as stored. */
  CodeLost: {},
  /** The account that came back from Google has no invitation. */
  NotInvited: {},
  SignIn: {},
  SignInFailed: {},
  Unreachable: {},
});
type Screen = typeof Screen.Type;

/** Why Google sent the browser back without a login, from the address. */
export const signInProblem = (search: string): Screen | undefined => {
  const error = new URLSearchParams(search).get("error");
  if (error === null) {
    return;
  }
  return error === INVITATION_REQUIRED
    ? Screen.NotInvited()
    : Screen.SignInFailed();
};

/** The first screen for a browser that is not ready to show notes. */
export const screenFor = (closed: Closed): Screen => {
  switch (closed) {
    case "AwaitingActivation":
      return Screen.Activation();
    case "AwaitingApproval":
      return Screen.Approval();
    case "SignedOut":
      return Screen.SignIn();
    case "Trusted":
      return Screen.CodeLost();
    default:
      return Screen.Unreachable();
  }
};

const EntryMessage = UiSchema.TaggedEnum({
  ClickedActivate: {},
  ClickedCopy: { code: Schema.String },
  ClickedReopen: {},
  ClickedSignIn: {},
  ClickedSignOut: {},
  ClickedStored: { code: Schema.String },
  Copied: { worked: Schema.Boolean },
  Failed: {},
  FoundEmail: { email: Schema.NullOr(Schema.String) },
  /** The browser is already on its way to another page. */
  Leaving: {},
  ReceivedCode: { code: Schema.String },
  ReplacedCode: {},
});

class EntryServer extends Context.Service<EntryServer>()("pingo/EntryServer", {
  make: Effect.gen(function* () {
    const options = { baseUrl: location.origin };
    const { login } = yield* HttpApiClient.make(LoginApi, options);
    const { browser } = yield* HttpApiClient.make(PingoApi, options);
    return { browser, login };
  }),
}) {
  static readonly layer = Layer.effect(EntryServer, EntryServer.make).pipe(
    Layer.provide(FetchHttpClient.layer)
  );
}

/** Opens Pingo again, which decides once more what to show. */
const reopen = Effect.sync(() => {
  location.replace("/");
  return EntryMessage.Leaving();
});

const orFailed = <E, R>(
  effect: Effect.Effect<typeof EntryMessage.Type, E, R>
) =>
  effect.pipe(
    Effect.timeout("20 seconds"),
    Effect.catchCause(() => Effect.succeed(EntryMessage.Failed()))
  );

class SignIn extends Command.Service<SignIn>()("entry/SignIn", {
  success: EntryMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      EntryServer,
      ({ login }) =>
        () =>
          login.start().pipe(
            Effect.map(({ url }) => {
              location.assign(url);
              return EntryMessage.Leaving();
            }),
            orFailed
          )
    )
  );
}

class SignOut extends Command.Service<SignOut>()("entry/SignOut", {
  success: EntryMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      EntryServer,
      ({ login }) =>
        () =>
          login
            .end()
            .pipe(Effect.andThen(forgetOwner), Effect.andThen(reopen), orFailed)
    )
  );
}

class FindEmail extends Command.Service<FindEmail>()("entry/FindEmail", {
  success: EntryMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      EntryServer,
      ({ login }) =>
        () =>
          login.current().pipe(
            Effect.map((person) => person?.email ?? null),
            Effect.orElseSucceed(() => null),
            Effect.map((email) => EntryMessage.FoundEmail({ email }))
          )
    )
  );
}

class Activate extends Command.Service<Activate>()("entry/Activate", {
  success: EntryMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      EntryServer,
      ({ browser }) =>
        () =>
          browser.activate().pipe(
            Effect.map(({ recoveryCode }) =>
              EntryMessage.ReceivedCode({ code: recoveryCode })
            ),
            // Another browser was first, or the login ended meanwhile.
            Effect.catchTag(
              ["AlreadyActivated", "Unauthenticated"],
              () => reopen
            ),
            orFailed
          )
    )
  );
}

class ConfirmStored extends Command.Service<ConfirmStored>()(
  "entry/ConfirmStored",
  { args: { code: Schema.String }, success: EntryMessage }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      EntryServer,
      ({ browser }) =>
        ({ code }) =>
          browser.confirmRecoveryCode({ payload: { recoveryCode: code } }).pipe(
            Effect.andThen(reopen),
            Effect.catchTag(["Unapproved", "Unauthenticated"], () => reopen),
            Effect.catchTag("RecoveryCodeReplaced", () =>
              Effect.succeed(EntryMessage.ReplacedCode())
            ),
            orFailed
          )
    )
  );
}

const CopyCode = Command.make(
  "CopyCode",
  { args: { code: Schema.String } },
  ({ code }) =>
    Effect.tryPromise(() => navigator.clipboard.writeText(code)).pipe(
      Effect.match({
        onFailure: () => EntryMessage.Copied({ worked: false }),
        onSuccess: () => EntryMessage.Copied({ worked: true }),
      })
    )
);

const Reopen = Command.make("Reopen", {}, () => reopen);

const look = {
  main: "mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-solid px-4 font-semibold text-on disabled:opacity-60",
  plain:
    "mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-control px-4 font-semibold text-fg disabled:opacity-60",
  quiet:
    "mt-1.5 min-h-11 text-[0.9375rem] text-soft underline-offset-4 hover:underline",
};

const heading: Record<Screen["_tag"], { hint: string; title: string }> = {
  Activation: { hint: text.activationHint, title: text.activationTitle },
  Approval: { hint: text.approvalHint, title: text.approvalTitle },
  Code: { hint: text.codeHint, title: text.codeTitle },
  CodeLost: { hint: text.codeLostHint, title: text.codeLostTitle },
  NotInvited: { hint: text.invitationHint, title: text.invitationTitle },
  SignIn: { hint: text.signInHint, title: text.signInTitle },
  SignInFailed: { hint: text.signInFailedHint, title: text.signInFailedTitle },
  Unreachable: { hint: text.unreachableHint, title: text.unreachableTitle },
};

/**
 * Everything between opening Pingo and the notes: signing in, activating the
 * first browser, storing the recovery code and waiting for approval. It holds
 * no notes. Finishing opens the page again, which then starts the app.
 */
export const Entry = Html.component({
  message: EntryMessage,
  model: Schema.Struct({
    email: Schema.NullOr(Schema.String),
    /** What the last action did, announced under the buttons. */
    notice: Schema.String,
    screen: Screen,
  }),
  name: "Entry",
  props: Schema.Struct({ screen: Screen }),
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) => {
      const { screen } = $.props;
      const next = $.set({ email: null, notice: "", screen });
      return screen._tag === "Activation" || screen._tag === "Approval"
        ? next.run(FindEmail.make())
        : next;
    },
    update: {
      ClickedActivate: ($) => $.evolve({ notice: "" }).run(Activate.make()),
      ClickedCopy: ($, { code }) => $.run(CopyCode.make({ code })),
      ClickedReopen: ($) => $.run(Reopen.make()),
      ClickedSignIn: ($) => $.evolve({ notice: "" }).run(SignIn.make()),
      ClickedSignOut: ($) => $.evolve({ notice: "" }).run(SignOut.make()),
      ClickedStored: ($, { code }) =>
        $.evolve({ notice: "" }).run(ConfirmStored.make({ code })),
      Copied: ($, { worked }) =>
        $.evolve({ notice: worked ? text.codeCopied : text.codeCopyFailed }),
      Failed: ($) => $.evolve({ notice: text.failed }),
      FoundEmail: ($, { email }) => $.evolve({ email }),
      Leaving: ($) => $.model,
      ReceivedCode: ($, { code }) =>
        $.evolve({ notice: "", screen: Screen.Code({ code }) }),
      ReplacedCode: ($) =>
        $.evolve({ notice: text.codeReplaced, screen: Screen.CodeLost() }),
    },
    view: (h, { email, notice, screen }) => {
      const busy =
        h.isRunning(Activate) ||
        h.isRunning(ConfirmStored) ||
        h.isRunning(SignIn) ||
        h.isRunning(SignOut);
      const action = (
        style: keyof typeof look,
        label: string,
        message: typeof EntryMessage.Type
      ) =>
        h.button
          .attr("type", "button")
          .disabled(busy)
          .class(look[style])
          .on("click", message)
          .children(label);

      const actions = () => {
        switch (screen._tag) {
          case "Activation":
            return [
              action("main", text.activate, EntryMessage.ClickedActivate()),
              action(
                "quiet",
                text.anotherAccount,
                EntryMessage.ClickedSignOut()
              ),
            ];
          case "Approval":
            return [
              action("plain", text.checkAgain, EntryMessage.ClickedReopen()),
              action(
                "quiet",
                text.anotherAccount,
                EntryMessage.ClickedSignOut()
              ),
            ];
          case "Code":
            return [
              action(
                "main",
                text.codeStored,
                EntryMessage.ClickedStored(screen)
              ),
              action("plain", text.copyCode, EntryMessage.ClickedCopy(screen)),
            ];
          case "CodeLost":
            return [
              action("main", text.newCode, EntryMessage.ClickedActivate()),
            ];
          case "NotInvited":
            return [
              action("main", text.anotherAccount, EntryMessage.ClickedSignIn()),
            ];
          case "SignIn":
          case "SignInFailed":
            return [action("main", text.signIn, EntryMessage.ClickedSignIn())];
          default:
            return [
              action("main", text.tryAgain, EntryMessage.ClickedReopen()),
            ];
        }
      };

      const { hint, title } = heading[screen._tag];
      return h.main
        .class(
          "flex min-h-dvh flex-col items-center px-6 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]"
        )
        .children(
          h.section
            .key(screen._tag)
            .class("my-auto w-full max-w-95 py-6")
            .children(
              h.div
                .class("-ml-2 mb-3 size-18")
                .children(PingoFace(h, h.id("entry"))),
              h.h1
                .class(
                  "mb-1.5 text-balance font-bold text-2xl text-fg leading-tight tracking-tight"
                )
                .children(title),
              h.p
                .class(
                  "mb-5 text-pretty text-[0.9375rem] text-soft leading-5.5"
                )
                .children(hint),
              email !== null &&
                h.p
                  .class("mb-2 text-[0.9375rem] text-soft leading-5.5")
                  .children(
                    `${text.signedInAs} `,
                    h.b
                      .class("font-semibold text-fg [overflow-wrap:anywhere]")
                      .children(email)
                  ),
              screen._tag === "Code" &&
                h.output
                  .attr("aria-label", text.code)
                  .class(
                    "mb-2 block select-all rounded-xl bg-panel px-4 py-3.5 font-bold text-[1.375rem] text-fg tabular-nums leading-8 tracking-wider"
                  )
                  .children(screen.code),
              ...actions(),
              h.p
                .attr("role", "status")
                .class(
                  "mt-3 min-h-5.5 text-pretty text-[0.9375rem] text-notice leading-5.5"
                )
                .children(notice)
            ),
          h.footer.class("flex gap-5 text-[0.9375rem] text-soft").children(
            ...(
              [
                ["/privacy", text.privacy],
                ["/terms", text.terms],
              ] as const
            ).map(([href, label]) =>
              h.a
                .attr("href", href)
                .class(
                  "flex min-h-11 items-center underline-offset-4 hover:underline"
                )
                .children(label)
            )
          )
        );
    },
  })
  .pipe(
    Component.provide(
      Layer.mergeAll(
        Activate.layer,
        ConfirmStored.layer,
        FindEmail.layer,
        SignIn.layer,
        SignOut.layer
      ).pipe(Layer.provide(EntryServer.layer))
    )
  );
