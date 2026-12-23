import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";
import { checkbox } from "#checkbox";
import { sheet, sheetAnswer } from "#sheet";
import { text } from "#text";
import { CheckSignOut, SignOutCheck } from "./check-sign-out.ts";
import { DeleteAccountNow } from "./delete-account-now.ts";

const DeleteAccountMessage = UiSchema.TaggedEnum({
  Checked: { check: SignOutCheck },
  ClickedDelete: {},
  ClickedSure: {},
  /** The sheet is gone. */
  Closed: {},
  FailedDelete: { problem: Schema.String },
  /** The browser is already on its way to the first screen. */
  Leaving: {},
  RequestedClose: {},
});
const DeleteAccountEvents = UiSchema.TaggedEnum({ Closed: {} });

/**
 * Asks before deleting the account, which nothing brings back. The person says
 * so twice: that they are sure, and then to delete. Mounting it opens the sheet,
 * and `Closed` says that it may go.
 */
export const DeleteAccount = Html.component({
  events: DeleteAccountEvents,
  message: DeleteAccountMessage,
  model: Schema.Struct({
    /** What was not sent yet. `null` until it is known. */
    check: Schema.NullOr(SignOutCheck),
    open: Schema.Boolean,
    /** Why the last try did not work. */
    problem: Schema.NullOr(Schema.String),
    sure: Schema.Boolean,
  }),
  name: "DeleteAccount",
})
  .make({
    init: ($) =>
      $.set({ check: null, open: true, problem: null, sure: false }).run(
        CheckSignOut.make().pipe(
          Command.map((check) => DeleteAccountMessage.Checked({ check }))
        )
      ),
    update: {
      Checked: ($, { check }) => $.evolve({ check }),
      ClickedDelete: ($) =>
        $.evolve({ problem: null }).run(
          DeleteAccountNow.make().pipe(
            Command.map((problem) =>
              problem === null
                ? DeleteAccountMessage.Leaving()
                : DeleteAccountMessage.FailedDelete({ problem })
            )
          )
        ),
      ClickedSure: ($) => $.evolve({ sure: (sure) => !sure }),
      Closed: ($) => $.emit(DeleteAccountEvents.Closed()),
      FailedDelete: ($, { problem }) => $.evolve({ problem }),
      Leaving: ($) => $.model,
      RequestedClose: ($) => $.evolve({ open: false }),
    },
    view: (h, { check, open, problem, sure }) =>
      AlertDialog(h, {
        onEmit: {
          RequestedClose: () => DeleteAccountMessage.RequestedClose(),
          RequestedOpen: () => undefined,
          Settled: (settled) =>
            settled.open ? undefined : DeleteAccountMessage.Closed(),
        },
        props: { open },
        view: (dialog) =>
          h.div(
            sheet(h, dialog, text.deleteAccountTitle, [
              dialog
                .description(
                  h.p.class("mt-1.5 text-pretty text-[0.9375rem] leading-5.5")
                )
                .children(text.deleteAccountHint),
              h.p
                .attr("role", "status")
                .class(
                  "mt-3 min-h-5.5 text-pretty text-[0.9375rem] leading-5.5",
                  check === null ? "text-soft" : "text-notice"
                )
                .children(
                  check === null
                    ? text.signOutChecking
                    : check.unsent > 0 && text.unsentDeleted(check.unsent)
                ),
              checkbox(
                h,
                sure,
                text.deleteAccountSure,
                DeleteAccountMessage.ClickedSure()
              ),
              problem !== null &&
                h.p
                  .attr("role", "alert")
                  .class("mb-3 text-[0.9375rem] text-notice leading-5.5")
                  .children(problem),
              h.div.class("flex flex-wrap gap-2.5").children(
                dialog
                  .close(dialog.initialFocus(h.button.class(sheetAnswer.plain)))
                  .children(text.cancel),
                h.button
                  .attr("type", "button")
                  .disabled(
                    !sure || check === null || h.isRunning(DeleteAccountNow)
                  )
                  .class(sheetAnswer.main)
                  .on("click", DeleteAccountMessage.ClickedDelete())
                  .children(text.deleteAccount)
              ),
            ])
          ),
      }),
  })
  .pipe(Component.provide([CheckSignOut.layer, DeleteAccountNow.layer]));
