import { Schema } from "effect";
import { Command, Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { AppRoute } from "#routes";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { CopyBody } from "./copy-body.ts";
import { CopyNotice, copyNotice } from "./copy-notice.ts";

const CopyButtonMessage = UiSchema.TaggedEnum({
  Clicked: {},
  FailedCopyBody: {},
  SucceededCopyBody: {},
});

const Navigation = Router.navigable(AppRoute);

const looks = {
  icon: "grid h-7 w-9 place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg max-md:size-11.5 max-md:text-text",
  main: "flex min-h-10 items-center justify-center gap-2 rounded-xl bg-solid px-4 font-semibold text-on max-md:min-h-12.5 max-md:flex-1",
  plain:
    "flex min-h-11 items-center gap-2 rounded-xl bg-control px-4 font-semibold text-fg",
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
    id: Schema.String,
    label: Schema.optional(Schema.String),
    look: Schema.Literals(["icon", "main", "plain"]),
  }),
})
  .make({
    init: () => null,
    update: {
      Clicked: ($) =>
        $.run(
          CopyBody.make({ id: $.props.id }).pipe(
            Command.map((outcome) =>
              outcome === "copied"
                ? CopyButtonMessage.SucceededCopyBody()
                : CopyButtonMessage.FailedCopyBody()
            )
          )
        ),
      FailedCopyBody: ($) =>
        $.send(CopyNotice, copyNotice.FailedCopy({ id: $.props.id }))
          .send(Toast, toast.Withdrawn())
          .run(
            Navigation.ReadNote.push({ params: { id: $.props.id } }).pipe(
              Command.asNoop
            )
          ),
      SucceededCopyBody: ($) =>
        $.send(CopyNotice, copyNotice.Copied()).send(
          Toast,
          toast.Said({ mood: "wink", words: text.copied })
        ),
    },
    view: (h) => {
      const { label = text.copyText, look } = h.props;
      return h.button
        .attrs({
          "aria-label": look === "icon" ? label : undefined,
          title: look === "icon" ? label : undefined,
          type: "button",
        })
        .class(looks[look])
        .on("click", CopyButtonMessage.Clicked())
        .children(Icon(h, "copy"), look !== "icon" && label);
    },
  })
  .pipe(Component.provide(CopyBody.layer));
