import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { AlertDialog } from "effect/ui/kit";
import { sheet, sheetAnswer } from "./sheet.ts";
import { text } from "./text.ts";

/**
 * Asks before something that cannot be undone. What can be undone never asks:
 * it offers the way back in the toast. The cursor starts on the harmless answer.
 */
export const askFirst = <M>(
  h: Html.H<M>,
  {
    action,
    busy,
    cancelled,
    closed,
    confirmed,
    open,
    problem,
    question,
  }: {
    /** The verb of the answer that does it. */
    readonly action: string;
    readonly busy: boolean;
    readonly cancelled: M;
    /** The sheet is gone, for whoever takes it off the page then. */
    readonly closed?: M;
    readonly confirmed: M;
    readonly open: boolean;
    /** Why the last try failed, if it did. It stays open to try again. */
    readonly problem: string | null;
    /** It stays while the sheet closes. `null` before the first one. */
    readonly question: {
      readonly details: View.Input<M>;
      /** More to read after the description. */
      readonly more?: View.Input<M>;
      readonly title: string;
    } | null;
  }
) =>
  AlertDialog(h, {
    onEmit: {
      RequestedClose: () => cancelled,
      RequestedOpen: () => undefined,
      Settled: (settled) => (settled.open ? undefined : closed),
    },
    props: { open },
    view: (dialog) =>
      h.div(
        question &&
          sheet(h, dialog, question.title, [
            dialog
              .description(
                h.p.class(
                  "mt-1.5 mb-4 text-pretty text-[0.9375rem] leading-5.5"
                )
              )
              .children(question.details),
            question.more,
            problem !== null &&
              h.p
                .attr("role", "alert")
                .class("mb-3 text-[0.9375rem] text-notice leading-5.5")
                .children(problem),
            h.div
              .class("flex flex-wrap gap-2.5")
              .children(
                dialog
                  .close(dialog.initialFocus(h.button.class(sheetAnswer.plain)))
                  .children(text.cancel),
                h.button
                  .attr("type", "button")
                  .disabled(busy)
                  .class(sheetAnswer.main)
                  .on("click", confirmed)
                  .children(action)
              ),
          ])
      ),
  });
