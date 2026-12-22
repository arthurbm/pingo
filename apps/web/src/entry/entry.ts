import { INVITATION_REQUIRED } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { PingoFace } from "#pingo";
import type { Closed } from "#this-browser";
import { AskServer, reopen, Step } from "./ask-server.ts";
import { EntryMessage } from "./entry-message.ts";
import { entryText as text } from "./entry-text.ts";
import { FindEmail } from "./find-email.ts";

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
      ClickedActivate: ($) =>
        $.evolve({ notice: "" }).run(AskServer.make({ step: Step.Activate() })),
      ClickedCopy: ($, { code }) => $.run(CopyCode.make({ code })),
      ClickedReopen: ($) => $.run(Reopen.make()),
      ClickedSignIn: ($) =>
        $.evolve({ notice: "" }).run(AskServer.make({ step: Step.SignIn() })),
      ClickedSignOut: ($) =>
        $.evolve({ notice: "" }).run(AskServer.make({ step: Step.SignOut() })),
      ClickedStored: ($, { code }) =>
        $.evolve({ notice: "" }).run(
          AskServer.make({ step: Step.ConfirmStored({ code }) })
        ),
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
      const busy = h.isRunning(AskServer);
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
              (screen._tag === "Activation" || screen._tag === "Approval") &&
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
                    "mb-2 block select-all text-balance rounded-xl bg-panel px-4 py-3.5 font-bold text-[1.375rem] text-fg tabular-nums leading-8 tracking-wider"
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
  .pipe(Component.provide([AskServer.layer, FindEmail.layer]));
