import type { Gesture } from "@pingo/mascot";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { Menu } from "effect/ui/kit";
import { AppearanceSheet } from "./appearance/appearance-sheet.ts";
import { DeleteAccount } from "./browsers/delete-account.ts";
import { SignOut } from "./browsers/sign-out.ts";
import { Icon } from "./icons.ts";
import { MovingPingo } from "./mascot/face.ts";
import type { Trouble } from "./notes/note-trouble.ts";
import { NoteTrouble } from "./notes/note-trouble.ts";
import { AppRoute } from "./routes.ts";
import { text } from "./text.ts";

const PingoMenuMessage = UiSchema.TaggedEnum({
  ClosedAppearance: {},
  ClosedDelete: {},
  ClosedSignOut: {},
  Picked: { value: Schema.String },
  RequestedClose: {},
  RequestedOpen: {},
});

const Trigger = Html.ref("PingoMenuTrigger", "button");

/**
 * Where the keyboard goes on from once a sheet of the menu closed. What opened
 * it was an item, which is gone.
 */
const backToTrigger = () =>
  HtmlCommand.Focus.make({ ref: Trigger }).pipe(Command.asNoop);

const items = [
  { label: text.allowWork, value: "allow" },
  { label: text.browsers, value: "browsers" },
  { label: text.collections, value: "collections" },
  { label: text.labels, value: "labels" },
  { label: text.archive, value: "archive" },
  { label: text.trash, value: "trash" },
  { label: text.exportNotes, value: "export" },
  { label: text.appearance, value: "appearance" },
  { label: text.signOut, value: "signOut" },
  { label: text.deleteAccount, value: "delete" },
];

const itemLook =
  "flex min-h-12 cursor-pointer items-center gap-3.5 rounded-xl px-3 py-1.5 leading-5.5 font-medium text-fg outline-none data-highlighted:bg-tint [&_svg]:text-soft";

/** How he shows what the words beside him say. */
const faceOf: Record<NonNullable<Trouble>, Gesture> = {
  atRisk: "blocked",
  refused: "blocked",
  slow: "working",
  unreachable: "waiting",
};

/**
 * Pingo himself, who opens the menu of the app: everything that is not about
 * one **Note**.
 */
export const PingoMenu = Html.component({
  message: PingoMenuMessage,
  model: Schema.Struct({
    choosingLook: Schema.Boolean,
    deleting: Schema.Boolean,
    open: Schema.Boolean,
    signingOut: Schema.Boolean,
  }),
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
    init: () => ({
      choosingLook: false,
      deleting: false,
      open: false,
      signingOut: false,
    }),
    update: {
      ClosedAppearance: ($) =>
        $.evolve({ choosingLook: false }).run(backToTrigger()),
      ClosedDelete: ($) => $.evolve({ deleting: false }).run(backToTrigger()),
      ClosedSignOut: ($) =>
        $.evolve({ signingOut: false }).run(backToTrigger()),
      // The others are links.
      Picked: ($, { value }) =>
        $.evolve({
          choosingLook: value === "appearance",
          deleting: value === "delete",
          signingOut: value === "signOut",
        }),
      RequestedClose: ($) => $.evolve({ open: false }),
      RequestedOpen: ($) => $.evolve({ open: true }),
    },
    view: (h, { choosingLook, deleting, open, signingOut }) => {
      const trouble = AsyncResult.getOrElse(h.queries.trouble, () => null);
      return h.div.class("flex-none").children(
        Menu(h, {
          onEmit: {
            Highlighted: () => undefined,
            Picked: ({ value }) => PingoMenuMessage.Picked({ value }),
            RequestedClose: () => PingoMenuMessage.RequestedClose(),
            RequestedOpen: () => PingoMenuMessage.RequestedOpen(),
            RequestedQuery: () => undefined,
            Settled: () => undefined,
          },
          props: { items, open, sideOffset: 6 },
          view: (menu) =>
            h.div(
              menu
                .trigger({ element: h.button.ref(Trigger) })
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
                      menu
                        .linkItem({
                          closeOnClick: true,
                          element: h.a.attr("href", AppRoute.Allow.href()),
                          value: "allow",
                        })
                        .class(itemLook)
                        .children(Icon(h, "computer"), text.allowWork),
                      menu
                        .linkItem({
                          closeOnClick: true,
                          element: h.a.attr("href", AppRoute.Browsers.href()),
                          value: "browsers",
                        })
                        .class(itemLook)
                        .children(Icon(h, "phone"), text.browsers),
                      menu
                        .linkItem({
                          closeOnClick: true,
                          element: h.a.attr(
                            "href",
                            AppRoute.Collections.href()
                          ),
                          value: "collections",
                        })
                        .class(itemLook)
                        .children(Icon(h, "collections"), text.collections),
                      menu
                        .linkItem({
                          closeOnClick: true,
                          element: h.a.attr("href", AppRoute.Labels.href()),
                          value: "labels",
                        })
                        .class(itemLook)
                        .children(Icon(h, "label"), text.labels),
                      menu
                        .linkItem({
                          closeOnClick: true,
                          element: h.a.attr("href", AppRoute.Archive.href()),
                          value: "archive",
                        })
                        .class(itemLook)
                        .children(Icon(h, "archive"), text.archive),
                      menu
                        .linkItem({
                          closeOnClick: true,
                          element: h.a.attr("href", AppRoute.Trash.href()),
                          value: "trash",
                        })
                        .class(itemLook)
                        .children(Icon(h, "trash"), text.trash),
                      menu
                        .linkItem({
                          closeOnClick: true,
                          element: h.a.attr("href", AppRoute.Export.href()),
                          value: "export",
                        })
                        .class(itemLook)
                        .children(Icon(h, "download"), text.exportNotes),
                      menu
                        .item({ element: h.div, value: "appearance" })
                        .class(itemLook)
                        .children(Icon(h, "drop"), text.appearance),
                      menu
                        .item({ element: h.div, value: "signOut" })
                        .class(itemLook)
                        .children(Icon(h, "leave"), text.signOut),
                      h.div
                        .attr("role", "presentation")
                        .class("mx-3 my-1.25 border-line border-t"),
                      menu
                        .item({ element: h.div, value: "delete" })
                        .class(itemLook)
                        .children(Icon(h, "personGone"), text.deleteAccount)
                    )
                )
            ),
        }),
        choosingLook &&
          AppearanceSheet(h, {
            onEmit: { Closed: () => PingoMenuMessage.ClosedAppearance() },
          }),
        deleting &&
          DeleteAccount(h, {
            onEmit: { Closed: () => PingoMenuMessage.ClosedDelete() },
          }),
        signingOut &&
          SignOut(h, {
            onEmit: { Closed: () => PingoMenuMessage.ClosedSignOut() },
            props: { atWork: false },
          })
      );
    },
  })
  .pipe(Component.provide(NoteTrouble.layer));
