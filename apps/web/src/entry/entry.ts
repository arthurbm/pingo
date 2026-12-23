import {
  ACCOUNTS_FULL,
  ALLOW_PATH,
  EMAIL_NOT_VERIFIED,
  TOO_MANY_ACCOUNTS,
  TOO_MANY_REQUESTS,
  WorkRequestId,
} from "@pingo/domain";
import { Schema } from "effect";
import type { View } from "effect/ui";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import type { IconName } from "#icons";
import { Icon } from "#icons";
import { MovingPingo } from "#mascot/face";
import { WORK_PATH } from "#routes";
import { waitOf } from "#text";
import type { Barrier } from "#this-browser";
import { AskForWork, AwaitAnswer } from "./ask-for-work.ts";
import { reopen, SignIn } from "./ask-server.ts";
import { EntryMessage } from "./entry-message.ts";
import { entryText as text } from "./entry-text.ts";
import { letIn } from "./let-in.ts";
import { QrCode } from "./qr-code.ts";

/** What the person sees between opening Pingo and reaching their notes. */
const Screen = UiSchema.TaggedEnum({
  /** On the phone that scanned a QR code, before it can answer. */
  Allowing: {},
  /** Too many requests in a short time. */
  Busy: {},
  /** Too many new people came from this network. */
  Crowded: {},
  /** The owner deleted the account, here or elsewhere. */
  Deleted: {},
  /** The owner ended the access of this personal browser. */
  Ended: {},
  /** The operator allows no more accounts. */
  Full: {},
  /** Whose device this is, which decides everything else. */
  Start: {},
  SignInFailed: {},
  Unreachable: {},
  /** Google does not know whether the address is of this person. */
  Unverified: {},
  /** A work computer asks, and shows the QR code meanwhile. */
  Work: {},
  WorkEnded: {},
  WorkRefused: {},
  /** The time to answer the request passed. */
  WorkUnanswered: {},
  /** The time of the access itself passed. */
  WorkOver: {},
});
type Screen = typeof Screen.Type;

/** Why Google sent the browser back without a login, from the address. */
export const signInProblem = (search: string): Screen | undefined => {
  const error = new URLSearchParams(search).get("error");
  if (error === null) {
    return;
  }
  switch (error) {
    case ACCOUNTS_FULL:
      return Screen.Full();
    case EMAIL_NOT_VERIFIED:
      return Screen.Unverified();
    case TOO_MANY_ACCOUNTS:
      return Screen.Crowded();
    case TOO_MANY_REQUESTS:
      return Screen.Busy();
    default:
      return Screen.SignInFailed();
  }
};

const isRequest = Schema.is(WorkRequestId);

/** The request a phone scanned, from the address it opened or came back to. */
export const scannedRequest = ({
  pathname,
  search,
}: Pick<Location, "pathname" | "search">): string | null => {
  const id = pathname.startsWith(`${ALLOW_PATH}/`)
    ? pathname.slice(ALLOW_PATH.length + 1)
    : new URLSearchParams(search).get("request");
  return isRequest(id) ? id : null;
};

/** The first screen for a browser that is not ready to show notes. */
export const screenFor = (
  { closed, restricted }: Barrier,
  request: string | null
): Screen => {
  if (closed._tag === "Unreachable") {
    return Screen.Unreachable();
  }
  if (closed._tag === "Busy") {
    return Screen.Busy();
  }
  // Whatever ended here before is erased by now, and this asks for something new.
  if (location.pathname === WORK_PATH) {
    return Screen.Work();
  }
  if (closed._tag === "Ended" && !restricted) {
    return closed.accountDeleted ? Screen.Deleted() : Screen.Ended();
  }
  if (closed._tag === "Ended") {
    return Screen.WorkEnded();
  }
  if (closed._tag === "AccessExpired") {
    return Screen.WorkOver();
  }
  return request === null ? Screen.Start() : Screen.Allowing();
};

/** Nothing to smile at: an end, or something that did not work. */
const SERIOUS: ReadonlySet<Screen["_tag"]> = new Set([
  "Busy",
  "Crowded",
  "Deleted",
  "Ended",
  "Full",
  "SignInFailed",
  "Unreachable",
  "Unverified",
  "WorkEnded",
  "WorkOver",
  "WorkRefused",
  "WorkUnanswered",
]);

const Reopen = Command.make("Reopen", {}, () => reopen);
const LetIn = Command.make("LetIn", {}, () => letIn);

const look = {
  main: "press mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-solid px-4 font-semibold text-on disabled:opacity-70",
  plain:
    "press mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-control px-4 font-semibold text-fg disabled:opacity-70",
  quiet:
    "mt-1.5 inline-flex min-h-11 items-center text-[0.9375rem] text-soft underline-offset-4 hover:underline",
};

const heading: Record<Screen["_tag"], { hint: string; title: string }> = {
  Allowing: { hint: text.allowingHint, title: text.allowingTitle },
  Busy: { hint: text.busyHint, title: text.busyTitle },
  Crowded: { hint: text.crowdedHint, title: text.crowdedTitle },
  Deleted: { hint: text.deletedHint, title: text.deletedTitle },
  Ended: { hint: text.endedHint, title: text.endedTitle },
  Full: { hint: text.fullHint, title: text.fullTitle },
  SignInFailed: { hint: text.signInFailedHint, title: text.signInFailedTitle },
  Start: { hint: text.startHint, title: text.startTitle },
  Unreachable: { hint: text.unreachableHint, title: text.unreachableTitle },
  Unverified: { hint: text.unverifiedHint, title: text.unverifiedTitle },
  Work: { hint: text.workHint, title: text.workTitle },
  WorkEnded: { hint: text.workEndedHint, title: text.workEndedTitle },
  WorkOver: { hint: text.workOverHint, title: text.workOverTitle },
  WorkRefused: { hint: text.workRefusedHint, title: text.workRefusedTitle },
  WorkUnanswered: {
    hint: text.workUnansweredHint,
    title: text.workUnansweredTitle,
  },
};

const WIDE: ReadonlySet<Screen["_tag"]> = new Set(["Start", "Work"]);

/** One of the two kinds of device. Neither looks like the usual answer. */
const kind = <M>(
  h: Html.H<M>,
  icon: IconName,
  title: string,
  hint: string,
  action: View.Input<M>
) =>
  h.section
    .class("flex flex-col rounded-2xl border border-line bg-panel p-4.5")
    .children(
      h.div
        .class("flex items-center gap-3 text-fg [&_svg]:size-6")
        .children(
          Icon(h, icon),
          h.h2
            .class("wrap-break-word min-w-0 font-bold text-lg leading-6")
            .children(title)
        ),
      h.p
        .class("mt-1.5 mb-1 flex-1 text-pretty text-[0.9375rem] leading-5.5")
        .children(hint),
      action
    );

const spaced = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/**
 * Everything between opening Pingo and the notes: saying whose device this is,
 * signing in, and showing a QR code at work. It holds no notes. Finishing opens
 * the page again, which then starts the app.
 */
export const Entry = Html.component({
  message: EntryMessage,
  model: Schema.Struct({
    /** What the last action did, announced under the buttons. */
    notice: Schema.String,
    screen: Screen,
    waiting: Schema.NullOr(
      Schema.Struct({
        code: Schema.String,
        id: Schema.String,
        number: Schema.String,
      })
    ),
  }),
  name: "Entry",
  props: Schema.Struct({
    /** What a phone scanned, to come back to after signing in. */
    request: Schema.NullOr(Schema.String),
    screen: Screen,
  }),
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) => {
      const { screen } = $.props;
      const first = $.set({ notice: "", screen, waiting: null });
      return screen._tag === "Work" ? first.run(AskForWork.make()) : first;
    },
    update: {
      ClickedAskAgain: ($) =>
        $.evolve({ notice: "", screen: Screen.Work(), waiting: null }).run(
          AskForWork.make()
        ),
      ClickedReopen: ($) => $.run(Reopen.make()),
      ClickedSignIn: ($) =>
        $.evolve({ notice: "" }).run(SignIn.make({ request: $.props.request })),
      ClickedStart: ($) =>
        $.evolve({ notice: "", screen: Screen.Start(), waiting: null }),
      Failed: ($, { seconds }) =>
        $.evolve({
          notice:
            seconds === null ? text.failed : text.tooMany(waitOf(seconds)),
        }),
      Heard: ($, { status }) => {
        switch (status._tag) {
          case "Waiting":
            return $.evolve({ screen: Screen.Work(), waiting: status });
          // The code stays, faded: nobody should still try to scan it.
          case "Refused":
            return $.evolve({ screen: Screen.WorkRefused() });
          case "Approved":
            return $.run(LetIn.make());
          default:
            return $.evolve({ screen: Screen.WorkUnanswered() });
        }
      },
      Leaving: ($) => $.model,
    },
    view: (h, { notice, screen, waiting }) => {
      const busy = h.isRunning(SignIn) || h.isRunning(AskForWork);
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
      const link = (style: keyof typeof look, label: string, href: string) =>
        h.a.attr("href", href).class(look[style]).children(label);
      const signIn = (style: keyof typeof look, label = text.signIn) =>
        action(style, label, EntryMessage.ClickedSignIn());

      const dead = screen._tag !== "Work";
      const steps = (request: NonNullable<typeof waiting>) =>
        h.ol
          .class(
            "grid content-start gap-4 text-pretty text-[0.9375rem] leading-5.5"
          )
          .children(
            h.li.children(
              h.b
                .class("block font-semibold text-base text-fg")
                .children(text.workScan),
              text.workScanHint
            ),
            h.li.children(
              h.b
                .class("block font-semibold text-base text-fg")
                .children(text.workCheck),
              h.span
                .attr("aria-label", `${text.number} ${request.number}`)
                .class(
                  "mt-1 block font-bold text-[2.5rem] text-fg tabular-nums leading-none tracking-wider"
                )
                .children(request.number)
            ),
            h.li.children(
              h.b
                .class("block font-semibold text-base text-fg")
                .children(text.workNoCamera),
              `${text.workNoCameraHint} `,
              h.span
                .attr("aria-label", `${text.code} ${request.code}`)
                .class(
                  "whitespace-nowrap font-bold text-fg text-lg tabular-nums tracking-wide"
                )
                .children(spaced(request.code))
            )
          );
      const code = () =>
        waiting === null
          ? notice !== "" &&
            action("main", text.tryAgain, EntryMessage.ClickedAskAgain())
          : h.div
              .key(waiting.id)
              .onMount(AwaitAnswer())
              .class("grid gap-x-9 gap-y-5 md:grid-cols-[17rem_minmax(0,1fr)]")
              .children(
                h.div
                  .class("max-w-68 max-md:mx-auto max-md:w-full")
                  .children(
                    QrCode(
                      h,
                      `${location.origin}${ALLOW_PATH}/${waiting.id}`,
                      text.qrCode,
                      dead
                    )
                  ),
                dead
                  ? h.div
                      .class(
                        "content-center transition-opacity duration-swap ease-out starting:opacity-0"
                      )
                      .children(
                        action(
                          "main",
                          text.askAgain,
                          EntryMessage.ClickedAskAgain()
                        )
                      )
                  : steps(waiting)
              );

      const actions = () => {
        switch (screen._tag) {
          case "Start":
            return [
              h.div
                .class(
                  "grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 md:gap-4"
                )
                .children(
                  kind(h, "phone", text.mine, text.mineHint, signIn("plain")),
                  kind(
                    h,
                    "computer",
                    text.atWork,
                    text.atWorkHint,
                    link("plain", text.showCode, WORK_PATH)
                  )
                ),
            ];
          case "Work":
            return [code(), link("quiet", text.back, "/")];
          case "WorkEnded":
          case "WorkOver":
            return [
              link("main", text.askAgain, WORK_PATH),
              action("quiet", text.back, EntryMessage.ClickedStart()),
            ];
          case "WorkRefused":
          case "WorkUnanswered":
            return [
              waiting === null
                ? action("main", text.askAgain, EntryMessage.ClickedAskAgain())
                : code(),
              link("quiet", text.back, "/"),
            ];
          case "Allowing":
            return [signIn("main")];
          case "Deleted":
          case "Ended":
            return [
              signIn("main"),
              action("quiet", text.back, EntryMessage.ClickedStart()),
            ];
          case "SignInFailed":
            return [signIn("main"), link("quiet", text.back, "/")];
          case "Crowded":
          case "Full":
          case "Unverified":
            return [
              signIn("main", text.anotherAccount),
              link("quiet", text.back, "/"),
            ];
          default:
            return [
              action("main", text.tryAgain, EntryMessage.ClickedReopen()),
            ];
        }
      };

      const { hint, title } = heading[screen._tag];
      // With a code it is one screen, whatever became of the request.
      const kindOf = waiting === null ? screen._tag : "Work";
      return h.main
        .class(
          "flex min-h-dvh flex-col items-center px-6 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]"
        )
        .children(
          h.section
            .key(kindOf)
            .class(
              "my-auto w-full py-6",
              WIDE.has(kindOf) ? "max-w-95 md:max-w-170" : "max-w-95"
            )
            .children(
              h.div.class("-ml-2 mb-3 size-18").children(
                MovingPingo(h, h.id("entry"), {
                  holds:
                    waiting !== null || SERIOUS.has(screen._tag)
                      ? "look"
                      : null,
                  part: "entry",
                  // Only the wait for a phone gets the sigh.
                  quietly: waiting === null,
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
  .pipe(Component.provide(SignIn.layer));
