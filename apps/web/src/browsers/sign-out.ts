import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";
import { sheet, sheetAnswer } from "#sheet";
import { text } from "#text";
import { CheckSignOut, SignOutCheck } from "./check-sign-out.ts";
import { SignOutNow } from "./sign-out-now.ts";

const SignOutMessage = UiSchema.TaggedEnum({
  Checked: { check: SignOutCheck },
  ClickedSignOut: {},
  /** The sheet is gone. */
  Closed: {},
  FailedSignOut: {},
  /** The browser is already on its way to the first screen. */
  Leaving: {},
  RequestedClose: {},
});
const SignOutEvents = UiSchema.TaggedEnum({ Closed: {} });

const warningsOf = ({ kept, last, unsent }: SignOutCheck) => [
  ...(unsent > 0
    ? [kept ? text.unsentKept(unsent) : text.unsentLost(unsent)]
    : []),
  ...(last === true ? [text.lastBrowser] : []),
  ...(last === null ? [text.lastBrowserUnknown] : []),
];

/**
 * Asks before signing out, after saying what it would cost. Mounting it opens
 * the sheet, and `Closed` says that it may go.
 */
export const SignOut = Html.component({
  events: SignOutEvents,
  message: SignOutMessage,
  model: Schema.Struct({
    /** `null` until everything is known. */
    check: Schema.NullOr(SignOutCheck),
    failed: Schema.Boolean,
    open: Schema.Boolean,
  }),
  name: "SignOut",
})
  .make({
    init: ($) =>
      $.set({ check: null, failed: false, open: true }).run(
        CheckSignOut.make().pipe(
          Command.map((check) => SignOutMessage.Checked({ check }))
        )
      ),
    update: {
      Checked: ($, { check }) => $.evolve({ check }),
      ClickedSignOut: ($) =>
        $.evolve({ failed: false }).run(
          SignOutNow.make().pipe(
            Command.map((outcome) =>
              outcome === "leaving"
                ? SignOutMessage.Leaving()
                : SignOutMessage.FailedSignOut()
            )
          )
        ),
      Closed: ($) => $.emit(SignOutEvents.Closed()),
      FailedSignOut: ($) => $.evolve({ failed: true }),
      Leaving: ($) => $.model,
      RequestedClose: ($) => $.evolve({ open: false }),
    },
    view: (h, { check, failed, open }) =>
      AlertDialog(h, {
        onEmit: {
          RequestedClose: () => SignOutMessage.RequestedClose(),
          RequestedOpen: () => undefined,
          Settled: (settled) =>
            settled.open ? undefined : SignOutMessage.Closed(),
        },
        props: { open },
        view: (dialog) =>
          h.div(
            sheet(h, dialog, text.signOutTitle, [
              dialog
                .description(
                  h.p.class("mt-1.5 text-pretty text-[0.9375rem] leading-5.5")
                )
                .children(text.signOutHint),
              h.div
                .attr("role", "status")
                .class(
                  "my-4 grid min-h-5.5 gap-3 text-pretty text-[0.9375rem] leading-5.5"
                )
                .children(
                  check === null
                    ? h.p.class("text-soft").children(text.signOutChecking)
                    : warningsOf(check).map((warning) =>
                        h.p.key(warning).class("text-notice").children(warning)
                      )
                ),
              failed &&
                h.p
                  .attr("role", "alert")
                  .class("mb-3 text-[0.9375rem] text-notice leading-5.5")
                  .children(text.failed),
              h.div.class("flex gap-2.5").children(
                dialog
                  .close(dialog.initialFocus(h.button.class(sheetAnswer.plain)))
                  .children(text.stay),
                h.button
                  .attr("type", "button")
                  .disabled(check === null || h.isRunning(SignOutNow))
                  .class(sheetAnswer.main)
                  .on("click", SignOutMessage.ClickedSignOut())
                  .children(text.signOut)
              ),
            ])
          ),
      }),
  })
  .pipe(Component.provide([CheckSignOut.layer, SignOutNow.layer]));
