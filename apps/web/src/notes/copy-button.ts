import { Effect, Schema } from "effect";
import { Command, Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { AppRoute } from "#routes";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { CopyNotice, copyNotice } from "./copy-notice.ts";
import { NoteSync } from "./note-sync.ts";

const CopyButtonMessage = UiSchema.TaggedEnum({
  Clicked: {},
  FailedCopyBody: {},
  SucceededCopyBody: {},
});

class CopyBody extends Command.Service<CopyBody>()("notes/CopyBody", {
  args: { id: Schema.String },
  success: CopyButtonMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ id }) =>
          // The clipboard needs the click, so nothing may come before this.
          Effect.tryPromise(() =>
            navigator.clipboard.writeText(sync.get(id)?.body ?? "")
          ).pipe(
            Effect.match({
              onFailure: () => CopyButtonMessage.FailedCopyBody(),
              onSuccess: () => CopyButtonMessage.SucceededCopyBody(),
            })
          )
    )
  );
}

const Navigation = Router.navigable(AppRoute);

const looks = {
  icon: "grid size-10 place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg max-md:size-11.5 max-md:text-text",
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
      Clicked: ($) => $.run(CopyBody.make({ id: $.props.id })),
      FailedCopyBody: ($) =>
        $.send(CopyNotice, copyNotice.FailedCopy({ id: $.props.id })).run(
          Navigation.ReadNote.push({ params: { id: $.props.id } }).pipe(
            Command.asNoop
          )
        ),
      SucceededCopyBody: ($) =>
        $.send(CopyNotice, copyNotice.Copied()).send(
          Toast,
          toast.Said({ words: text.copied })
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
