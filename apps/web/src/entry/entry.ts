import { INVITATION_REQUIRED } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { MovingPingo } from "#mascot/face";
import { TakeCursor } from "#take-cursor";
import type { Closed } from "#this-browser";
import { AskServer, reopen, Step } from "./ask-server.ts";
import { AwaitDecision } from "./await-decision.ts";
import { EntryMessage } from "./entry-message.ts";
import { entryText as text } from "./entry-text.ts";

/** What the person sees between opening Pingo and reaching their notes. */
const Screen = UiSchema.TaggedEnum({
  /** A **Restricted Session** reached its end. */
  AccessExpired: {},
  /** The first browser may be activated here. */
  Activation: {},
  /** A trusted browser has to decide. It shows the same number. */
  Approval: { number: Schema.String },
  /** The only time the code is visible. */
  Code: { code: Schema.String },
  /** The browser is trusted, but its code was never confirmed as stored. */
  CodeLost: {},
  Ended: {},
  Expired: {},
  /** The account that came back from Google has no invitation. */
  NotInvited: {},
  /** For the PIN that was emailed. */
  Pin: { email: Schema.String },
  /** For someone without any trusted browser left. */
  Recovery: {},
  Refused: {},
  SignIn: {},
  SignInFailed: {},
  Unreachable: {},
  /** For the address that gets the PIN of a work browser. */
  WorkSignIn: {},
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

const screens: Record<Exclude<Closed["_tag"], "AwaitingApproval">, Screen> = {
  AccessExpired: Screen.AccessExpired(),
  AwaitingActivation: Screen.Activation(),
  Ended: Screen.Ended(),
  Expired: Screen.Expired(),
  // It asks before this page opens, so asking did not work.
  NotAsked: Screen.Unreachable(),
  Refused: Screen.Refused(),
  // Ready, so it never gets here.
  Restricted: Screen.Unreachable(),
  SignedOut: Screen.SignIn(),
  Trusted: Screen.CodeLost(),
  Unreachable: Screen.Unreachable(),
};

/** The first screen for a browser that is not ready to show notes. */
export const screenFor = (closed: Closed): Screen =>
  closed._tag === "AwaitingApproval"
    ? Screen.Approval({ number: closed.number })
    : screens[closed._tag];

/** Nothing to smile at: a wait, or an end. */
const SERIOUS: ReadonlySet<Screen["_tag"]> = new Set([
  "AccessExpired",
  "Approval",
  "Ended",
  "Expired",
  "NotInvited",
  "Refused",
  "SignInFailed",
  "Unreachable",
]);

const ACCOUNT_SCREENS: ReadonlySet<Screen["_tag"]> = new Set([
  "AccessExpired",
  "Activation",
  "Approval",
  "Ended",
  "Expired",
  "Recovery",
  "Refused",
]);

/** Whether the screen depends on which account is signed in, and so names it. */
export const namesAccount = ({ _tag }: Screen) => ACCOUNT_SCREENS.has(_tag);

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
  main: "press mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-solid px-4 font-semibold text-on disabled:opacity-60",
  plain:
    "press mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-control px-4 font-semibold text-fg disabled:opacity-60",
  quiet:
    "mt-1.5 min-h-11 text-[0.9375rem] text-soft underline-offset-4 hover:underline",
};

const heading: Record<
  Exclude<Screen["_tag"], "Pin">,
  { hint: string; title: string }
> = {
  AccessExpired: {
    hint: text.accessExpiredHint,
    title: text.accessExpiredTitle,
  },
  Activation: { hint: text.activationHint, title: text.activationTitle },
  Approval: { hint: text.approvalHint, title: text.approvalTitle },
  Code: { hint: text.codeHint, title: text.codeTitle },
  CodeLost: { hint: text.codeLostHint, title: text.codeLostTitle },
  Ended: { hint: text.endedHint, title: text.endedTitle },
  Expired: { hint: text.expiredHint, title: text.expiredTitle },
  NotInvited: { hint: text.invitationHint, title: text.invitationTitle },
  Recovery: { hint: text.recoveryHint, title: text.recoveryTitle },
  Refused: { hint: text.refusedHint, title: text.refusedTitle },
  SignIn: { hint: text.signInHint, title: text.signInTitle },
  SignInFailed: { hint: text.signInFailedHint, title: text.signInFailedTitle },
  Unreachable: { hint: text.unreachableHint, title: text.unreachableTitle },
  WorkSignIn: { hint: text.workHint, title: text.workTitle },
};
const headingOf = (screen: Screen) =>
  screen._tag === "Pin"
    ? { hint: text.pinHint(screen.email), title: text.pinTitle }
    : heading[screen._tag];

const digits = (typed = "") => typed.replaceAll(/\D/gu, "");

/**
 * Everything between opening Pingo and the notes: signing in, activating the
 * first browser, storing the recovery code, waiting for approval and recovering
 * access. It holds no notes. Finishing opens the page again, which then starts the app.
 */
export const Entry = Html.component({
  message: EntryMessage,
  model: Schema.Struct({
    /** What the last action did, announced under the buttons. */
    notice: Schema.String,
    screen: Screen,
  }),
  name: "Entry",
  props: Schema.Struct({
    /** Who is signed in. Known beforehand, because a late line moves buttons. */
    email: Schema.NullOr(Schema.String),
    /** Whether the login came from an email PIN. It can never be personal. */
    restricted: Schema.Boolean,
    screen: Screen,
  }),
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) => ({ notice: "", screen: $.props.screen }),
    update: {
      ClickedActivate: ($) =>
        $.evolve({ notice: "" }).run(AskServer.make({ step: Step.Activate() })),
      ClickedAskAgain: ($) =>
        $.evolve({ notice: "" }).run(AskServer.make({ step: Step.AskAgain() })),
      ClickedCopy: ($, { code }) => $.run(CopyCode.make({ code })),
      ClickedLostBrowsers: ($) =>
        $.evolve({ notice: "", screen: Screen.Recovery() }),
      ClickedReopen: ($) => $.run(Reopen.make()),
      ClickedSignIn: ($) =>
        $.evolve({ notice: "" }).run(AskServer.make({ step: Step.SignIn() })),
      ClickedSignOut: ($) =>
        $.evolve({ notice: "" }).run(AskServer.make({ step: Step.SignOut() })),
      ClickedStored: ($, { code }) =>
        $.evolve({ notice: "" }).run(
          AskServer.make({ step: Step.ConfirmStored({ code }) })
        ),
      ClickedWork: ($) => $.evolve({ notice: "", screen: Screen.WorkSignIn() }),
      Copied: ($, { worked }) =>
        $.evolve({ notice: worked ? text.codeCopied : text.codeCopyFailed }),
      Decided: ($) => $.run(Reopen.make()),
      Failed: ($) => $.evolve({ notice: text.failed }),
      Leaving: ($) => $.model,
      ReceivedCode: ($, { code }) =>
        $.evolve({ notice: "", screen: Screen.Code({ code }) }),
      Recovered: ($, { code }) =>
        $.evolve({ notice: text.codeUsed, screen: Screen.Code({ code }) }),
      RefusedCode: ($, { tooMany }) =>
        $.evolve({
          notice: tooMany ? text.recoveryTooMany : text.recoveryRefused,
        }),
      RefusedPin: ($, { tooMany }) =>
        $.evolve({ notice: tooMany ? text.pinTooMany : text.pinRefused }),
      ReplacedCode: ($) =>
        $.evolve({ notice: text.codeReplaced, screen: Screen.CodeLost() }),
      SentPin: ($, { email }) =>
        $.evolve({ notice: "", screen: Screen.Pin({ email }) }),
      SubmittedEmail: ($, { email }) =>
        $.evolve({ notice: "" }).run(
          AskServer.make({ step: Step.SendPin({ email }) })
        ),
      SubmittedPin: ($, { email, pin }) =>
        $.evolve({ notice: "" }).run(
          AskServer.make({ step: Step.SignInWithPin({ email, pin }) })
        ),
      SubmittedCode: ($, { code }) =>
        $.evolve({ notice: "" }).run(
          AskServer.make({ step: Step.Recover({ code }) })
        ),
    },
    view: (h, { notice, screen }) => {
      const { email, restricted } = h.props;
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

      const anotherAccount = action(
        "quiet",
        restricted ? text.anotherEmail : text.anotherAccount,
        EntryMessage.ClickedSignOut()
      );
      const otherWaysIn = h.div
        .class("mt-1.5 flex flex-wrap gap-x-6")
        .children(
          !restricted &&
            action(
              "quiet",
              text.lostBrowsers,
              EntryMessage.ClickedLostBrowsers()
            ),
          anotherAccount
        );

      // Uncontrolled, as every field here. See `NoteField`.
      const field = (
        label: string,
        attributes: Record<string, string>,
        style = ""
      ) =>
        h.label.class("mt-4 block text-sm text-soft").children(
          label,
          h.input
            .attrs({ ...attributes, required: "" })
            .onMount(TakeCursor())
            .class(
              "mt-1.75 h-12 w-full rounded-xl border border-line bg-panel px-3.5 text-[1.0625rem] text-fg",
              style
            )
        );
      const submit = (label: string) =>
        h.button
          .attr("type", "submit")
          .disabled(busy)
          .class(look.main)
          .children(label);

      const actions = () => {
        switch (screen._tag) {
          case "Activation":
            return [
              action("main", text.activate, EntryMessage.ClickedActivate()),
              anotherAccount,
            ];
          case "Approval":
            return [otherWaysIn];
          case "AccessExpired":
          case "Ended":
          case "Expired":
          case "Refused":
            return [
              action("main", text.askAgain, EntryMessage.ClickedAskAgain()),
              otherWaysIn,
            ];
          case "Recovery":
            return [
              h.form
                .on("submit", ({ fields }) =>
                  EntryMessage.SubmittedCode({ code: fields.code ?? "" })
                )
                .children(
                  field(
                    text.code,
                    {
                      autocapitalize: "characters",
                      autocomplete: "off",
                      name: "code",
                      spellcheck: "false",
                      type: "text",
                    },
                    "uppercase tabular-nums tracking-wide"
                  ),
                  submit(text.recover)
                ),
              action("quiet", text.back, EntryMessage.ClickedReopen()),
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
            return [
              action("main", text.signIn, EntryMessage.ClickedSignIn()),
              action("quiet", text.workSignIn, EntryMessage.ClickedWork()),
            ];
          case "WorkSignIn":
            return [
              h.form
                .on("submit", ({ fields }) =>
                  EntryMessage.SubmittedEmail({
                    email: (fields.email ?? "").trim(),
                  })
                )
                .children(
                  field(text.email, {
                    autocomplete: "email",
                    name: "email",
                    type: "email",
                  }),
                  submit(text.sendPin)
                ),
              action("quiet", text.back, EntryMessage.ClickedReopen()),
            ];
          case "Pin":
            return [
              h.form
                .on("submit", ({ fields }) =>
                  EntryMessage.SubmittedPin({
                    email: screen.email,
                    pin: digits(fields.pin),
                  })
                )
                .children(
                  field(
                    text.pin,
                    {
                      autocomplete: "one-time-code",
                      inputmode: "numeric",
                      name: "pin",
                      type: "text",
                    },
                    "tabular-nums tracking-[0.3em]"
                  ),
                  submit(text.next)
                ),
              action("quiet", text.anotherEmail, EntryMessage.ClickedWork()),
            ];
          default:
            return [
              action("main", text.tryAgain, EntryMessage.ClickedReopen()),
            ];
        }
      };

      const { hint, title } = headingOf(screen);
      return h.main
        .class(
          "flex min-h-dvh flex-col items-center px-6 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]"
        )
        .children(
          h.section
            .key(screen._tag)
            .class("my-auto w-full max-w-95 py-6")
            .children(
              h.div.class("-ml-2 mb-3 size-18").children(
                MovingPingo(h, h.id("entry"), {
                  holds: SERIOUS.has(screen._tag) ? "look" : null,
                  part: "entry",
                  // Only a wait gets the sigh.
                  quietly: screen._tag !== "Approval",
                })
              ),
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
              screen._tag === "Approval" && [
                h.p
                  .attr("aria-label", `${text.number} ${screen.number}`)
                  .class(
                    "mb-5 font-bold text-[2.75rem] text-fg tabular-nums leading-none tracking-wider"
                  )
                  .onMount(AwaitDecision({ number: screen.number }))
                  .children(screen.number),
                h.p
                  .class(
                    "mb-4 text-pretty text-[0.9375rem] text-soft leading-5.5"
                  )
                  .children(text.approvalNote),
              ],
              namesAccount(screen) &&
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
                  .children(
                    // Each group brings the hyphen before it. At the start of a
                    // line that hyphen hangs outside, where it is cut off, so
                    // no line shows a loose one and a copy still has them all.
                    h.span
                      .class("block overflow-x-clip")
                      .children(
                        h.span
                          .class("-ml-[1ch] block")
                          .children(
                            screen.code
                              .split("-")
                              .map((group, index) =>
                                h.span
                                  .class("inline-block whitespace-nowrap")
                                  .children(
                                    h.span
                                      .class("inline-block w-[1ch] text-center")
                                      .children(index > 0 && "-"),
                                    group
                                  )
                              )
                          )
                      )
                  ),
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
  .pipe(Component.provide(AskServer.layer));
