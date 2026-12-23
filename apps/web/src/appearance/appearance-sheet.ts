import { Effect, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Dialog, makeRadioGroup } from "effect/ui/kit";
import { Icon } from "#icons";
import { PingoFace } from "#pingo";
import { sheet, sheetAnswer } from "#sheet";
import { text } from "#text";
import { appearance, drops, themes } from "./appearance.ts";
import { changeLook } from "./change-look.ts";

const Theme = Schema.Literals(themes);
const Drop = Schema.Literals(drops);
const ThemeChoice = makeRadioGroup({ value: Theme });
const DropChoice = makeRadioGroup({ value: Drop });

const AppearanceMessage = UiSchema.TaggedEnum({
  Applied: {},
  /** The sheet is gone. */
  Closed: {},
  PickedDrop: { drop: Drop },
  PickedTheme: { theme: Theme },
  RequestedClose: {},
});
const AppearanceEvents = UiSchema.TaggedEnum({ Closed: {} });

const Apply = Command.make(
  "ApplyAppearance",
  { args: { drop: Drop, theme: Theme } },
  (chosen) =>
    Effect.sync(() => {
      changeLook(chosen);
      return AppearanceMessage.Applied();
    })
);

const label = "mb-2 font-semibold text-fg text-sm";
/** The ring of the one chosen. Its mark says the same without color. */
const ring = "shadow-[inset_0_0_0_2px_var(--accent)]";

/**
 * The theme and the drop of this browser. Each choice shows at once, in the
 * page above the sheet. Mounting it opens the sheet, and `Closed` says that it
 * may go.
 */
export const AppearanceSheet = Html.component({
  events: AppearanceEvents,
  message: AppearanceMessage,
  model: Schema.Struct({
    /** The drop each theme remembers. */
    drops: Schema.Struct({ grafite: Drop, mel: Drop }),
    open: Schema.Boolean,
    /** Whether a drop was picked here, and so may hop. */
    picked: Schema.Boolean,
    theme: Theme,
  }),
  name: "AppearanceSheet",
}).make({
  init: () => ({
    drops: appearance.drops(),
    open: true,
    picked: false,
    theme: appearance.current().theme,
  }),
  update: {
    Applied: ($) => $.model,
    Closed: ($) => $.emit(AppearanceEvents.Closed()),
    PickedDrop: ($, { drop }) => {
      const { theme } = $.model;
      return $.evolve({
        drops: (kept) => ({ ...kept, [theme]: drop }),
        picked: true,
      }).run(Apply.make({ drop, theme }));
    },
    PickedTheme: ($, { theme }) =>
      $.evolve({ picked: false, theme }).run(
        Apply.make({ drop: $.model.drops[theme], theme })
      ),
    RequestedClose: ($) => $.evolve({ open: false }),
  },
  view: (h, { drops: kept, open, picked, theme: chosen }) =>
    Dialog(h, {
      onEmit: {
        RequestedClose: () => AppearanceMessage.RequestedClose(),
        RequestedOpen: () => undefined,
        Settled: (settled) =>
          settled.open ? undefined : AppearanceMessage.Closed(),
      },
      props: { open },
      view: (dialog) =>
        h.div(
          sheet(
            h,
            dialog,
            text.appearance,
            [
              ThemeChoice(h, {
                key: "theme",
                onEmit: {
                  Picked: ({ value }) =>
                    AppearanceMessage.PickedTheme({ theme: value }),
                },
                props: {
                  items: themes.map((value) => ({ value })),
                  value: chosen,
                },
                view: (group) =>
                  group
                    .root(h.div.attr("aria-label", text.theme))
                    .class(
                      "mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2.5"
                    )
                    .children(
                      themes.map((theme) =>
                        group
                          .radio({ element: h.button, value: theme })
                          // In its own colors, with the drop it remembers.
                          .attrs({
                            "data-drop": kept[theme],
                            "data-theme": theme,
                          })
                          .class(
                            "flex min-h-16 items-center gap-2 rounded-xl border border-line bg-bg px-3 text-left font-semibold text-fg",
                            theme === chosen && ring
                          )
                          .children(
                            h.span
                              .class(
                                "relative size-7 flex-none min-[22rem]:size-9"
                              )
                              .children(
                                h.span
                                  .attr(
                                    "data-rises",
                                    theme === chosen ? "" : undefined
                                  )
                                  .class("block")
                                  .children(
                                    PingoFace(h, h.id(`theme-${theme}`))
                                  )
                              ),
                            h.span
                              .class("min-w-0 flex-1")
                              .children(text.themeNames[theme]),
                            theme === chosen &&
                              h.span
                                .class("text-accent")
                                .children(Icon(h, "check"))
                          )
                      )
                    ),
              }),
              h.h3.class("mt-5", label).children(text.dropColor),
              DropChoice(h, {
                key: "drop",
                onEmit: {
                  Picked: ({ value }) =>
                    AppearanceMessage.PickedDrop({ drop: value }),
                },
                props: {
                  items: drops.map((value) => ({ value })),
                  value: kept[chosen],
                },
                view: (group) =>
                  group
                    .root(h.div.attr("aria-label", text.dropColor))
                    .class(
                      "-mx-1.5 grid grid-cols-[repeat(auto-fit,minmax(3.25rem,1fr))] gap-1"
                    )
                    .children(
                      drops.map((drop) =>
                        group
                          .radio({ element: h.button, value: drop })
                          .class(
                            "flex flex-col items-center gap-1 rounded-xl pt-2 pb-2 text-[0.8125rem] leading-4.5",
                            drop === kept[chosen]
                              ? `bg-tint font-bold text-fg ${ring}`
                              : "text-text hover:bg-tint"
                          )
                          .children(
                            h.span
                              .attr("data-drop", drop)
                              .class(
                                "size-10",
                                picked && drop === kept[chosen] && "hops"
                              )
                              .children(PingoFace(h, h.id(`drop-${drop}`))),
                            text.dropNames[drop]
                          )
                      )
                    ),
              }),
              // In the color of the actions, which the sheet covers on a phone.
              h.div
                .class("mt-5 flex")
                .children(
                  dialog
                    .close(
                      dialog.initialFocus(h.button.class(sheetAnswer.main))
                    )
                    .children(text.done)
                ),
            ],
            { clear: true }
          )
        ),
    }),
});
