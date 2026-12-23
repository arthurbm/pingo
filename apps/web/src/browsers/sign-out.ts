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
  FailedSignOut: { problem: Schema.String },
  /** The browser is already on its way to the first screen. */
  Leaving: {},
  RequestedClose: {},
});
const SignOutEvents = UiSchema.TaggedEnum({ Closed: {} });

const warningOf = ({ kept, unsent }: SignOutCheck) =>
  kept ? text.unsentKept(unsent) : text.unsentLost(unsent);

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
    open: Schema.Boolean,
    /** Why the last try did not work. */
    problem: Schema.NullOr(Schema.String),
  }),
  name: "SignOut",
  props: Schema.Struct({
    /** A work browser comes back in another way. */
    atWork: Schema.Boolean,
  }),
})
  .make({
    init: ($) =>
      $.set({ check: null, open: true, problem: null }).run(
        CheckSignOut.make().pipe(
          Command.map((check) => SignOutMessage.Checked({ check }))
        )
      ),
    update: {
      Checked: ($, { check }) => $.evolve({ check }),
      ClickedSignOut: ($) =>
        $.evolve({ problem: null }).run(
          SignOutNow.make().pipe(
            Command.map((problem) =>
              problem === null
                ? SignOutMessage.Leaving()
                : SignOutMessage.FailedSignOut({ problem })
            )
          )
        ),
      Closed: ($) => $.emit(SignOutEvents.Closed()),
      FailedSignOut: ($, { problem }) => $.evolve({ problem }),
      Leaving: ($) => $.model,
      RequestedClose: ($) => $.evolve({ open: false }),
    },
    view: (h, { check, open, problem }) =>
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
                .children(
                  h.props.atWork ? text.signOutWorkHint : text.signOutHint
                ),
              h.div
                .attr("role", "status")
                .class(
                  "my-4 grid min-h-5.5 gap-3 text-pretty text-[0.9375rem] leading-5.5"
                )
                .children(
                  check === null
                    ? h.p.class("text-soft").children(text.signOutChecking)
                    : check.unsent > 0 &&
                        h.p.class("text-notice").children(warningOf(check))
                ),
              problem !== null &&
                h.p
                  .attr("role", "alert")
                  .class("mb-3 text-[0.9375rem] text-notice leading-5.5")
                  .children(problem),
              h.div.class("flex flex-wrap gap-2.5").children(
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
