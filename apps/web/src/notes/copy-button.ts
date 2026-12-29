import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { CopyBody } from "./copy-body.ts";
import { CopyNotice, copyNotice } from "./copy-notice.ts";
import { OpenNote } from "./open-note.ts";

const CopyButtonMessage = UiSchema.TaggedEnum({
  Clicked: { quick: Schema.Boolean },
  FailedCopyBody: {},
  SucceededCopyBody: { quick: Schema.Boolean },
});

const looks = {
  card: "grid size-9 place-items-center rounded-lg text-text hover:bg-tint hover:text-fg",
  /** Under an editor. A phone has a square there, beside the labels. */
  dock: "flex h-12.5 min-w-12.5 flex-none items-center justify-center gap-2 rounded-xl bg-solid px-3 font-semibold text-on transition-colors duration-swap ease-out aria-disabled:bg-control aria-disabled:text-soft md:ml-auto md:px-4",
  icon: "grid h-7 w-9 place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg max-md:size-11.5 max-md:text-text",
  main: "flex min-h-10 items-center justify-center gap-2 rounded-xl bg-solid px-4 font-semibold text-on max-md:min-h-12.5 max-md:flex-1",
  plain:
    "flex min-h-11 items-center gap-2 rounded-xl bg-control px-4 font-semibold text-fg",
};

/** The copy and the check mark in one place, which take turns. */
const bothIcons = <M>(
  h: Html.H<M>,
  copied: { readonly quick: boolean } | null
) => {
  const one = (name: "check" | "copy", shows: boolean) =>
    h.span
      .class(
        "col-start-1 row-start-1 transition-[opacity,scale] duration-swap ease-out",
        copied?.quick && "duration-0",
        !shows && "opacity-0 motion-safe:scale-60"
      )
      .children(Icon(h, name));
  return h.span
    .class("grid place-items-center")
    .children(one("copy", copied === null), one("check", copied !== null));
};

/**
 * Copies the exact body of a **Note**. If the browser refuses, it opens the
 * note so the text can be selected there.
 */
export const CopyButton = Html.component({
  message: CopyButtonMessage,
  model: Schema.Null,
  name: "CopyButton",
  props: Schema.Struct({
    /** Whether there is no text to copy yet. */
    blank: Schema.optional(Schema.Boolean),
    id: Schema.String,
    label: Schema.optional(Schema.String),
    look: Schema.Literals(["card", "dock", "icon", "main", "plain"]),
  }),
  reads: { notice: CopyNotice },
})
  .make({
    init: () => null,
    update: {
      Clicked: ($, { quick }) =>
        $.run(
          CopyBody.make({ id: $.props.id }).pipe(
            Command.map((outcome) =>
              outcome === "copied"
                ? CopyButtonMessage.SucceededCopyBody({ quick })
                : CopyButtonMessage.FailedCopyBody()
            )
          )
        ),
      FailedCopyBody: ($) =>
        $.send(CopyNotice, copyNotice.FailedCopy({ id: $.props.id }))
          .send(Toast, toast.Withdrawn())
          .run(
            OpenNote.make({ id: $.props.id, to: "read" }).pipe(Command.asNoop)
          ),
      SucceededCopyBody: ($, { quick }) =>
        $.send(CopyNotice, copyNotice.Copied({ id: $.props.id, quick })).send(
          Toast,
          toast.Said({ mood: "wink", words: text.copied })
        ),
    },
    view: (h) => {
      const { blank = false, label = text.copyText, look } = h.props;
      const { copied: last } = h.reads.notice;
      const copied = last?.id === h.props.id ? last : null;
      const bare = look === "card" || look === "icon";
      const inDock = look === "dock";
      return (
        h.button
          .attrs({
            "aria-disabled": blank ? "true" : undefined,
            "aria-label": bare || inDock ? label : undefined,
            title: bare || inDock ? label : undefined,
            type: "button",
          })
          .class(looks[look])
          // A key gives a click that no pointer made.
          .on("click", ({ pointerType }) =>
            blank
              ? undefined
              : CopyButtonMessage.Clicked({ quick: pointerType === "" })
          )
          // Under a text, it leaves the cursor and the phone's keyboard there.
          .on("pointerdown", () => undefined, {
            preventDefault: inDock ? "always" : false,
          })
          .children(
            bothIcons(h, copied),
            !bare && h.span.class(inDock && "max-md:hidden").children(label)
          )
      );
    },
  })
  .pipe(Component.provide(CopyBody.layer));
