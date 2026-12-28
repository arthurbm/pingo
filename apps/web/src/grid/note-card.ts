import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { IconName } from "#icons";
import { Icon } from "#icons";
import { CopyButton } from "#notes/copy-button";
import { freshBadge } from "#notes/fresh-badge";
import type { MenuFor } from "#notes/note-menu";
import { moreButton } from "#notes/note-menu";
import type { LocalNote } from "#notes/note-record";
import { WhoSees } from "#notes/who-sees";
import { AppRoute } from "#routes";
import { text, whenOf } from "#text";
import { FRAME_LINES } from "./arrange.ts";
import type { Card } from "./layout.ts";
import type { Preview } from "./shape.ts";
import { GAP, LINE, previewOf } from "./shape.ts";

/** Few enough letters for a card with room to show them larger. */
const LARGE = 32;
const LARGE_LINES = 4;
/**
 * From this width on, in rem, a card has room for the archive. A container query
 * would say the same, and work out every card again in each frame it moves.
 */
const ROOMY = 14.125;
/** Under this width the name of the **Collection** takes the place of the time. */
const COMPACT = 13;
/**
 * A finger that stays on a card opens its menu, as the button of a wider one
 * does. On an iPhone that does nothing, and the open note has the same menu.
 */
export const touch = matchMedia("not (pointer: fine)");
/** What a screen reader calls a **Note** without a title. */
const NAME = 120;

/** What a screen reader calls the card of a **Note**. */
export const cardName = (note: LocalNote) => nameOf(previewOf(note));

const nameOf = ({ start, title }: Preview) => {
  if (title !== "") {
    return title;
  }
  const line = start.replaceAll("\n", " ");
  return line.length > NAME
    ? `${line.slice(0, line.lastIndexOf(" ", NAME)).trimEnd()}…`
    : line || text.emptyNote;
};

const bodyLook = ({ brief, start }: Preview, { lines }: Card) => {
  if (!brief) {
    return "text-[0.9375rem] leading-6";
  }
  return lines >= LARGE_LINES && start.length <= LARGE
    ? "text-balance font-medium text-[1.4375rem] text-fg leading-7.5"
    : "font-medium text-[1.1875rem] text-fg leading-6";
};

/** The button that moves a pinned card. The host gives it what it does. */
export const gripLook =
  "grid size-9 flex-none cursor-grab place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg active:scale-100 data-moving:cursor-grabbing data-moving:text-accent";

/**
 * The actions of a card: three at most, so the narrowest one keeps its middle,
 * where people press to open it. **Copy** always shows. Everything else is in
 * the menu beside it. A pinned card has its grip as the third. Any other one
 * offers the archive there, to a mouse and where there is room.
 *
 * All but **Copy** show once a mouse or the keyboard reaches the card. A finger
 * cannot point without pressing, so there they always show.
 */
const actions = <M>(
  h: Html.H<M>,
  note: LocalNote,
  grip: View.Input<M>,
  menuOpen: boolean,
  /** The width of the card, in rem. */
  width: number,
  { archived, asked }: CardEvents<M>
) =>
  h.div
    .class("relative z-1 ml-auto flex h-4.25 flex-none items-center")
    .children(
      h.div
        .class(
          "flex h-4.25 items-center pointer-fine:absolute pointer-fine:right-full bg-(--paper,var(--panel)) pointer-fine:pl-2 pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100",
          // At once for the keyboard, which is already there.
          "transition-opacity duration-hint ease-out group-focus-within:duration-0 motion-reduce:duration-0",
          menuOpen && "pointer-fine:opacity-100",
          // It stays for a screen reader, and for the menu to open there.
          width < COMPACT && !grip && "pointer-coarse:sr-only"
        )
        .children(
          grip ||
            // Text that could not be saved has no place there.
            (note.state._tag !== "Refused" &&
              h.button
                .attrs({
                  "aria-label": text.archiveNote,
                  title: text.archiveNote,
                  type: "button",
                })
                .class(
                  "hidden size-9 place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg",
                  width >= ROOMY && "pointer-fine:grid"
                )
                .on("click", archived(note.id))
                .children(Icon(h, "archive"))),
          moreButton(h, note.id, menuOpen, "card", asked)
        ),
      CopyButton(h, { key: note.id, props: { id: note.id, look: "card" } })
    );

/** What a card tells its grid. */
export interface CardEvents<M> {
  readonly archived: (id: string) => M;
  readonly asked: (menu: NonNullable<MenuFor>) => M;
  readonly focused: (id: string) => M;
}

/**
 * One **Note** on the grid. It is placed by `left` and `top`, so `transform` is
 * free to move it. The whole card opens it.
 */
export const noteCard = <M>(
  h: Html.H<M>,
  note: LocalNote,
  card: Card,
  /** The width of a column, in rem. */
  column: number,
  /** Of all the notes, drawn or not. */
  count: number,
  /** Whether it just came from another device. */
  fresh: boolean,
  atWork: boolean,
  pending: boolean,
  /** Its **Collection**. Nothing for the **Inbox**. */
  name: string | undefined,
  icon: IconName,
  color: string,
  paper: string | undefined,
  /** Who sees it there, when that is anyone else. */
  words: string | undefined,
  /** Whether the menu is open for it. */
  menuOpen: boolean,
  events: CardEvents<M>,
  /** Only a pinned one has it. See `gripLook`. */
  grip?: View.Input<M>,
  look?: string
) => {
  const preview = previewOf(note);
  const { lines, span, title } = card;
  const width = span * column - GAP;
  const meta = `card-${note.id}`;
  const refused = note.state._tag === "Refused";
  const status = (refused && text.notSaved) || (pending && text.pending);
  const shown = lines - title;
  const compact = width < COMPACT;
  const time = [whenOf(note.editedAt), ...note.labels].join(" · ");
  return (
    h.li
      .key(note.id)
      .attrs({
        "aria-posinset": `${card.index + 1}`,
        "aria-setsize": `${count}`,
        "data-item": note.id,
      })
      .class(
        "group contain-strict absolute scroll-my-4 overflow-hidden rounded-xl border border-(--edge,var(--line)) bg-(--paper,var(--panel)) px-4 pt-[0.8125rem] hover:border-control has-[>a:focus-visible]:outline-2 has-[>a:focus-visible]:outline-accent has-[>a:focus-visible]:-outline-offset-2",
        paper,
        look
      )
      .style({
        height: `${(lines + FRAME_LINES) * LINE - GAP}rem`,
        left: `${card.column * column}rem`,
        top: `${card.top * LINE}rem`,
        width: `${width}rem`,
      })
      // Asked as it happens, because how it happens matters.
      .on("focusin", () => events.focused(note.id))
      .children(
        h.a
          .attrs({
            "aria-describedby": `${meta} ${meta}-who`,
            "aria-label": nameOf(preview),
            "data-card": note.id,
            href: AppRoute.ReadNote.href({ params: { id: note.id } }),
          })
          .class("absolute inset-0 z-1 rounded-xl outline-none")
          .on(
            "contextmenu",
            () =>
              touch.matches
                ? events.asked({ id: note.id, method: "touch", open: true })
                : undefined,
            { preventDefault: touch.matches }
          ),
        h.div
          .class("overflow-hidden")
          .style({ height: `${lines * LINE}rem` })
          .children(
            preview.title !== "" &&
              h.h3
                .class(
                  "wrap-anywhere line-clamp-2 font-bold text-[1.0625rem] text-fg leading-6"
                )
                .children(preview.title),
            shown > 0 &&
              h.p
                .class(
                  "wrap-anywhere line-clamp-(--lines) whitespace-pre-wrap [tab-size:2]",
                  bodyLook(preview, card)
                )
                .style({ "--lines": `${shown}` })
                .children(
                  preview.start ||
                    (preview.title === "" &&
                      h.span.class("text-soft").children(text.emptyNote))
                )
          ),
        h.div
          .class(
            "absolute inset-x-0 bottom-1.5 flex h-9 flex-col justify-center pr-1.5 pl-4 text-[0.8125rem] text-soft leading-4.25"
          )
          .children(
            h.div.class("flex h-4.25 items-center gap-2").children(
              name !== undefined &&
                h.span
                  .class(color, "flex-none [&_svg]:size-4")
                  .children(Icon(h, icon)),
              h.p
                .id(meta)
                .class("min-w-0 truncate")
                .children(
                  fresh && freshBadge(h),
                  status
                    ? h.b.class("font-semibold text-notice").children(status)
                    : name !== undefined &&
                        h.span.class(color, "font-medium").children(name),
                  compact && name !== undefined
                    ? h.span.class("sr-only").children(`, ${time}`)
                    : [(status || name !== undefined) && ", ", time]
                ),
              actions(h, note, grip, menuOpen, width, events)
            ),
            // Who sees it has a line of its own, over the actions, so that none
            // of them ever cuts it.
            (words !== undefined || (!atWork && note.held)) &&
              h.p
                .id(`${meta}-who`)
                .class(
                  "pointer-events-none relative z-2 truncate pl-6 font-semibold text-notice"
                )
                .children(
                  note.held
                    ? WhoSees(h, { key: note.id, props: { id: note.id } })
                    : words
                )
          )
      )
  );
};
