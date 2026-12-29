import { Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { AppearanceSheet } from "./appearance/appearance-sheet.ts";
import { DeleteAccount } from "./browsers/delete-account.ts";
import { SignOut } from "./browsers/sign-out.ts";
import { Icon } from "./icons.ts";
import { menuScreen } from "./menu-screen.ts";
import { AppRoute } from "./routes.ts";
import { text } from "./text.ts";

const Sheet = Schema.Literals(["appearance", "delete", "signOut"]);

const SettingsMessage = UiSchema.TaggedEnum({
  Clicked: { sheet: Sheet },
  Closed: {},
});

const buttons = {
  appearance: Html.ref("AppearanceButton", "button"),
  delete: Html.ref("DeleteButton", "button"),
  signOut: Html.ref("SignOutButton", "button"),
};

const rowLook =
  "-mx-3 flex min-h-13 w-[calc(100%+1.5rem)] items-center gap-3.5 rounded-xl px-3 py-1.5 text-left leading-5.5 font-medium text-fg hover:bg-tint [&_svg]:text-soft";

/**
 * What a person seldom changes: how this browser looks, who has access and the
 * account. What is about the notes stays in Pingo's menu.
 */
export const SettingsScreen = Html.component({
  message: SettingsMessage,
  model: Schema.Struct({ sheet: Schema.NullOr(Sheet) }),
  name: "SettingsScreen",
  /** Where its close button says it leads. */
  props: Schema.Struct({ close: Schema.String }),
}).make({
  init: () => ({ sheet: null }),
  update: {
    Clicked: (_, { sheet }) => ({ sheet }),
    Closed: ($) => {
      const { sheet } = $.model;
      const next = $.evolve({ sheet: null });
      return sheet === null
        ? next
        : next.run(
            HtmlCommand.Focus.make({ ref: buttons[sheet] }).pipe(Command.asNoop)
          );
    },
  },
  view: (h, { sheet }) => {
    const opens = (what: typeof Sheet.Type) =>
      h.button
        .ref(buttons[what])
        .attrs({ "aria-haspopup": "dialog", type: "button" })
        .class(rowLook)
        .on("click", SettingsMessage.Clicked({ sheet: what }));
    const leads = (href: string) => h.a.attr("href", href).class(rowLook);
    const closed = { onEmit: { Closed: () => SettingsMessage.Closed() } };
    return h.div
      .class("contents")
      .children(
        menuScreen(
          h,
          { close: h.props.close, title: text.settings },
          opens("appearance").children(Icon(h, "drop"), text.appearance),
          leads(AppRoute.Browsers.href()).children(
            Icon(h, "phone"),
            text.browsers
          ),
          leads(AppRoute.Export.href()).children(
            Icon(h, "download"),
            text.exportNotes
          ),
          h.hr.class("my-2 border-line"),
          opens("signOut").children(Icon(h, "leave"), text.signOut),
          opens("delete").children(Icon(h, "personGone"), text.deleteAccount)
        ),
        sheet === "appearance" && AppearanceSheet(h, closed),
        sheet === "delete" && DeleteAccount(h, closed),
        sheet === "signOut" &&
          SignOut(h, { ...closed, props: { atWork: false } })
      );
  },
});
