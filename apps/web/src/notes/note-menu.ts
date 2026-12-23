import { Effect, Schema } from "effect";
import { Command, Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Menu, MenuInteraction, MenuTrigger } from "effect/ui/kit";
import type { IconName } from "#icons";
import { Icon } from "#icons";
import { LabelPicker } from "#labels/label-picker";
import { FIRST, Pin } from "#pins/change-pins";
import { AppRoute } from "#routes";
import { text } from "#text";
import { Toast, toast } from "#toast";
import { BringBack } from "./bring-back.ts";
import { bookOf, LiveNotes } from "./live-notes.ts";
import { PutAway, putAwayToast } from "./put-away.ts";

/** Which **Note** the menu is about, and whether it is open. */
export const MenuFor = Schema.NullOr(
  Schema.Struct({
    id: Schema.String,
    method: MenuInteraction,
    open: Schema.Boolean,
  })
);
export type MenuFor = typeof MenuFor.Type;

/** Whether the menu is open for this **Note**. */
export const isMenuOpen = (menu: MenuFor, id: string): boolean =>
  menu?.open === true && menu.id === id;

/** The one menu of a screen, whatever card opens it. */
const MENU = "note-menu";
const triggerOf = (id: string) => `more-${id}`;

const looks = {
  card: "grid size-9 place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg data-popup-open:bg-tint data-popup-open:text-fg",
  icon: "grid size-11.5 place-items-center rounded-lg text-soft",
  main: "press grid min-h-12.5 min-w-12.5 place-items-center rounded-xl bg-control text-text",
};

/**
 * The button of a card that opens `NoteMenu`. It is no component of its own, so
 * thousands of rows cost nothing more. The host keeps what it says.
 */
export const moreButton = <M>(
  h: Html.H<M>,
  id: string,
  open: boolean,
  look: keyof typeof looks,
  clicked: (menu: NonNullable<MenuFor>) => M
) =>
  MenuTrigger(h, {
    element: h.button
      .attrs({
        "aria-label": text.moreActions,
        id: triggerOf(id),
        title: text.moreActions,
      })
      .class(looks[look]),
    onPress: ({ method }) => clicked({ id, method, open: !open }),
    props: { open, popupId: MENU },
  }).children(Icon(h, "more"));

const FocusTrigger = Command.make(
  "FocusTrigger",
  { args: { id: Schema.String } },
  ({ id }) =>
    Effect.sync(() =>
      document
        .querySelector<HTMLElement>(`#${CSS.escape(triggerOf(id))}`)
        ?.focus({ preventScroll: true })
    )
);

const MenuMessage = UiSchema.TaggedEnum({
  Closed: {},
  ClosedLabels: {},
  /** Their sheet is gone. */
  LeftLabels: {},
  Picked: { value: Schema.String },
});
const MenuEvents = UiSchema.TaggedEnum({
  Closed: {},
  /** Sent while the **Note** is still there, to move the cursor off it. */
  Leaves: { id: Schema.String },
});

const Navigation = Router.navigable(AppRoute);

const itemLook =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-fg outline-none data-highlighted:bg-tint max-md:min-h-12 [&_svg]:text-soft";

interface Item {
  readonly icon: IconName;
  readonly label: string;
  readonly value: string;
}

/**
 * What a **Note** can do besides **Copy**, which never hides in here. A screen
 * hosts one, and `moreButton` opens it from each card.
 */
export const NoteMenu = Html.component({
  events: MenuEvents,
  message: MenuMessage,
  model: Schema.Struct({
    /** The **Note** whose **Labels** are being chosen, or were last. */
    labelling: Schema.NullOr(
      Schema.Struct({ id: Schema.String, open: Schema.Boolean })
    ),
  }),
  name: "NoteMenu",
  props: Schema.Struct({
    /** In a **Restricted Session**, which pins nothing. */
    atWork: Schema.Boolean,
    menu: MenuFor,
    /** Whether the way to edit is already beside it. */
    reading: Schema.Boolean,
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: () => ({ labelling: null }),
    update: {
      Closed: ($) => $.emit(MenuEvents.Closed()),
      ClosedLabels: ($) =>
        $.evolve({ labelling: (last) => last && { ...last, open: false } }),
      LeftLabels: ($) =>
        $.model.labelling
          ? $.run(
              // What had the cursor before it was an item, which is gone.
              FocusTrigger.make({ id: $.model.labelling.id }).pipe(
                Command.asNoop
              )
            )
          : $.model,
      Picked: ($, { value }) => {
        const id = $.props.menu?.id;
        if (id === undefined) {
          return $.model;
        }
        switch (value) {
          case "archive":
          case "trash": {
            const where = value === "archive" ? "archived" : "trashed";
            return $.emit(MenuEvents.Leaves({ id }))
              .send(Toast, putAwayToast(bookOf($.queries.book), id, where))
              .run(PutAway.make({ id, where }));
          }
          case "edit":
            return $.run(
              Navigation.EditNote.push({ params: { id } }).pipe(Command.asNoop)
            );
          case "labels":
            return $.evolve({ labelling: { id, open: true } });
          case "unarchive":
            return $.send(
              Toast,
              toast.Said({ mood: "glad", words: text.noteBack })
            ).run(BringBack.make({ id }));
          default:
            return $.run(
              Pin.make({ id, place: value === "pin" ? FIRST : null })
            );
        }
      },
    },
    view: (h, { labelling }) => {
      const { atWork, menu: opened, reading } = h.props;
      const book = bookOf(h.queries.book);
      const id = opened?.id ?? "";
      const note = book?.notes.get(id);
      const pinned = book?.pins.includes(id);
      const items: readonly Item[] = [
        ...(reading
          ? []
          : [{ icon: "pen", label: text.edit, value: "edit" } as const]),
        ...(atWork || note?.archived
          ? []
          : [
              pinned
                ? ({
                    icon: "pin",
                    label: text.unpinNote,
                    value: "unpin",
                  } as const)
                : ({
                    icon: "pin",
                    label: text.pinNote,
                    value: "pin",
                  } as const),
            ]),
        { icon: "label", label: text.labels, value: "labels" },
        note?.archived
          ? { icon: "unarchive", label: text.unarchive, value: "unarchive" }
          : { icon: "archive", label: text.archiveNote, value: "archive" },
        { icon: "trash", label: text.moveToTrash, value: "trash" },
      ];
      // Text that could not be saved has no place in either.
      const shown = items.filter(
        ({ value }) =>
          note?.state._tag !== "Refused" ||
          !(value === "archive" || value === "trash")
      );
      return h.div.class("contents").children(
        Menu(h, {
          onEmit: {
            Highlighted: () => undefined,
            Picked: ({ value }) => MenuMessage.Picked({ value }),
            RequestedClose: () => MenuMessage.Closed(),
            RequestedOpen: () => undefined,
            RequestedQuery: () => undefined,
            Settled: () => undefined,
          },
          props: {
            align: "end",
            id: MENU,
            items: shown.map(({ label, value }) => ({ label, value })),
            open: opened?.open === true && note !== undefined,
            openMethod: opened?.method ?? "mouse",
            sideOffset: 4,
            triggerId: triggerOf(id),
          },
          view: (menu) =>
            menu
              .positioner(
                h.div.class("overflow-visible border-0 bg-transparent p-0")
              )
              .children(
                menu
                  .popup(
                    // It goes at once: the card it belongs to may be gone already,
                    // and it would fade in a corner of the page.
                    h.div.class(
                      "max-h-(--available-height) w-64 max-w-[calc(100vw-1rem)] origin-(--transform-origin) overflow-y-auto rounded-xl border border-line bg-panel p-1 text-base text-text shadow-[0_14px_36px_var(--shadow)] outline-none transition duration-swap ease-out data-starting-style:scale-97 data-starting-style:opacity-0 motion-reduce:transition-none"
                    )
                  )
                  .children(
                    shown.map(({ icon, label, value }) =>
                      menu
                        .item({ element: h.div, value })
                        .class(itemLook)
                        .children(Icon(h, icon), label)
                    )
                  )
              ),
        }),
        labelling &&
          LabelPicker(h, {
            onEmit: {
              Closed: () => MenuMessage.ClosedLabels(),
              Left: () => MenuMessage.LeftLabels(),
            },
            props: labelling,
          })
      );
    },
  })
  .pipe(
    Component.provide([
      BringBack.layer,
      LiveNotes.layer,
      Pin.layer,
      PutAway.layer,
    ])
  );
