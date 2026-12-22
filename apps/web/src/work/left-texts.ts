import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { LiveNotes } from "#notes/live-notes";
import { WORK_PATH } from "#routes";
import { text } from "#text";
import { Toast, toast } from "#toast";

const LeftTextsMessage = UiSchema.TaggedEnum({
  ClickedCopy: { all: Schema.String, id: Schema.String },
  Copied: {},
  FailedCopy: { id: Schema.String },
});

const CopyLeft = Command.make(
  "CopyLeft",
  { args: { all: Schema.String, id: Schema.String } },
  ({ all, id }) =>
    Effect.tryPromise(() => navigator.clipboard.writeText(all)).pipe(
      Effect.match({
        onFailure: () => {
          const shown = document.querySelector(
            `[data-left="${CSS.escape(id)}"]`
          );
          if (shown) {
            getSelection()?.selectAllChildren(shown);
          }
          return LeftTextsMessage.FailedCopy({ id });
        },
        onSuccess: () => LeftTextsMessage.Copied(),
      })
    )
);

/**
 * All that a work browser has once its time is over: what it did not send. If
 * it gets access again, the text goes on from here by itself.
 */
export const LeftTexts = Html.component({
  message: LeftTextsMessage,
  model: Schema.Struct({ failed: Schema.NullOr(Schema.String) }),
  name: "LeftTexts",
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ failed: null }),
    update: {
      ClickedCopy: ($, args) => $.run(CopyLeft.make(args)),
      Copied: ($) =>
        $.set({ failed: null }).send(
          Toast,
          toast.Said({ mood: "wink", words: text.copied })
        ),
      FailedCopy: ($, { id }) =>
        $.set({ failed: id }).send(Toast, toast.Withdrawn()),
    },
    view: (h, { failed }) => {
      const left = AsyncResult.match(h.queries.book, {
        onFailure: () => [],
        onInitial: () => [],
        onSuccess: ({ value }) => value.left,
      });
      return h.div.class("contents").children(
        left.length > 0 &&
          h.section
            .attr("aria-labelledby", h.id("left"))
            .class("mt-7 w-full max-w-160")
            .children(
              h.h2
                .id(h.id("left"))
                .class("font-semibold text-fg text-lg")
                .children(text.leftTitle(left.length)),
              h.p.class("mt-1 text-pretty").children(text.leftHint),
              left.map(({ body, id, title }) =>
                h.article
                  .key(id)
                  .class("mt-4 rounded-2xl bg-panel p-4.5")
                  .children(
                    h.div
                      .attrs({ "data-left": id, tabindex: "0" })
                      .class(
                        "wrap-anywhere max-h-72 select-text overflow-y-auto whitespace-pre-wrap text-fg leading-6.75 [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin]"
                      )
                      .children(
                        title !== "" && h.b.class("mb-2 block").children(title),
                        body
                      ),
                    failed === id &&
                      h.p
                        .attr("role", "alert")
                        .class("mt-3 text-notice")
                        .children(text.copyFailed),
                    h.button
                      .attr("type", "button")
                      .class(
                        "mt-3.5 flex min-h-11 items-center gap-2 rounded-xl bg-solid px-4 font-semibold text-on"
                      )
                      .on(
                        "click",
                        LeftTextsMessage.ClickedCopy({
                          all: [title, body].filter(Boolean).join("\n\n"),
                          id,
                        })
                      )
                      .children(Icon(h, "copy"), text.copyMine)
                  )
              ),
              h.p.class("mt-5 text-pretty").children(
                text.askAgainHint,
                " ",
                h.a
                  .attrs({
                    href: WORK_PATH,
                    rel: "noopener",
                    // This page is where the text is, so it has to stay.
                    target: "_blank",
                  })
                  .class(
                    "font-semibold text-accent underline underline-offset-4"
                  )
                  .children(text.askAgain)
              )
            )
      );
    },
  })
  .pipe(Component.provide(LiveNotes.layer));
