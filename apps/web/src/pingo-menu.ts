import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Menu } from "effect/ui/kit";
import type { IconName } from "./icons.ts";
import { Icon } from "./icons.ts";
import { MovingPingo } from "./mascot/face.ts";
import { faceOf } from "./mascot/trouble-face.ts";
import { NoteTrouble } from "./notes/note-trouble.ts";
import { AppRoute } from "./routes.ts";
import { text } from "./text.ts";

const PingoMenuMessage = UiSchema.TaggedEnum({
  RequestedClose: {},
  RequestedOpen: {},
});

interface Item {
  readonly href: string;
  readonly icon: IconName;
  readonly label: string;
}

/** Where the notes are kept, and then what is about the app. */
const groups: readonly (readonly Item[])[] = [
  [
    {
      href: AppRoute.Collections.href(),
      icon: "collections",
      label: text.collections,
    },
    { href: AppRoute.Labels.href(), icon: "label", label: text.labels },
    { href: AppRoute.Archive.href(), icon: "archive", label: text.archive },
    { href: AppRoute.Trash.href(), icon: "trash", label: text.trash },
  ],
  [
    { href: AppRoute.Allow.href(), icon: "computer", label: text.allowWork },
    { href: AppRoute.Settings.href(), icon: "settings", label: text.settings },
  ],
];

const items = groups.flat().map(({ href, label }) => ({ label, value: href }));

const itemLook =
  "flex min-h-12 cursor-pointer items-center gap-3.5 rounded-xl px-3 py-1.5 leading-5.5 font-medium text-fg outline-none data-highlighted:bg-tint [&_svg]:text-soft";

/**
 * Pingo himself, who opens the menu of the app: everything that is not about
 * one **Note**. It stays short: what a person seldom needs is in the settings.
 */
export const PingoMenu = Html.component({
  message: PingoMenuMessage,
  model: Schema.Struct({ open: Schema.Boolean }),
  name: "PingoMenu",
  props: Schema.Struct({
    /** Whether his name has room beside him. */
    named: Schema.Boolean,
    /** The **Note** on screen with him. */
    noteId: Schema.String,
    /** False in a pane that keeps its place out of sight. */
    shown: Schema.Boolean,
    /** Whether he idles while no other Pingo does. Never beside a text. */
    spare: Schema.Boolean,
  }),
  queries: {
    trouble: {
      args: ({ props }) => ({ id: props.noteId }),
      query: NoteTrouble,
    },
  },
})
  .make({
    init: () => ({ open: false }),
    update: {
      RequestedClose: () => ({ open: false }),
      RequestedOpen: () => ({ open: true }),
    },
    view: (h, { open }) => {
      const trouble = AsyncResult.getOrElse(h.queries.trouble, () => null);
      return h.div.class("flex-none").children(
        Menu(h, {
          onEmit: {
            Highlighted: () => undefined,
            // Each one is a link.
            Picked: () => undefined,
            RequestedClose: () => PingoMenuMessage.RequestedClose(),
            RequestedOpen: () => PingoMenuMessage.RequestedOpen(),
            RequestedQuery: () => undefined,
            Settled: () => undefined,
          },
          props: { items, open, sideOffset: 6 },
          view: (menu) =>
            h.div(
              menu
                .trigger({ element: h.button })
                .attrs({ "aria-label": text.menu, type: "button" })
                .class(
                  "flex min-h-11 items-center gap-1.5 rounded-xl pr-1 font-bold text-fg text-xl md:text-[1.1875rem]"
                )
                .children(
                  h.span.class("size-11 flex-none md:size-10").children(
                    MovingPingo(h, h.id("brand"), {
                      holds: trouble && faceOf[trouble],
                      idles: h.props.spare ? "spare" : "never",
                      part: "header",
                      shown: h.props.shown,
                    })
                  ),
                  h.props.named &&
                    h.span.class("@max-[14rem]:sr-only").children("Pingo"),
                  h.props.named &&
                    h.span
                      .class("text-soft [&_svg]:size-3.5")
                      .children(Icon(h, "down"))
                ),
              menu
                .positioner(
                  h.div.class("overflow-visible border-0 bg-transparent p-0")
                )
                .children(
                  menu
                    .popup(
                      h.div.class(
                        "max-h-(--available-height) w-76 max-w-[calc(100vw-1rem)] origin-(--transform-origin) overflow-y-auto rounded-2xl border border-line bg-panel p-1.25 text-base text-text shadow-[0_14px_36px_var(--shadow)] outline-none transition duration-swap ease-out data-ending-style:scale-97 data-starting-style:scale-97 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none"
                      )
                    )
                    .children(
                      groups.flatMap((group, at) => [
                        at > 0 &&
                          menu.separator(
                            h.div.class("mx-3 my-1.25 border-line border-t")
                          ),
                        ...group.map(({ href, icon, label }) =>
                          menu
                            .linkItem({
                              closeOnClick: true,
                              element: h.a.attr("href", href),
                              value: href,
                            })
                            .class(itemLook)
                            .children(Icon(h, icon), label)
                        ),
                      ])
                    )
                )
            ),
        })
      );
    },
  })
  .pipe(Component.provide(NoteTrouble.layer));
