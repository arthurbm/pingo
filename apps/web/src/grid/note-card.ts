import type { Html } from "effect/ui/html";
import type { IconName } from "#icons";
import { Icon } from "#icons";
import { CopyButton } from "#notes/copy-button";
import type { LocalNote } from "#notes/note-record";
import { WhoSees } from "#notes/who-sees";
import { AppRoute } from "#routes";
import { text, whenOf } from "#text";
import { TrashButton } from "#trash/trash-button";
import { FRAME_LINES } from "./arrange.ts";
import type { Card } from "./layout.ts";
import type { Preview } from "./shape.ts";
import { GAP, LINE, previewOf } from "./shape.ts";

/** Few enough letters for a card with room to show them larger. */
const LARGE = 32;
const LARGE_LINES = 4;
/** What a screen reader calls a **Note** without a title. */
const NAME = 120;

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

/**
 * The actions of a card. **Copy** always shows. Whatever else a card can do
 * goes before it, and shows once a mouse or the keyboard reaches the card. A
 * finger cannot point without pressing, so there it always shows.
 */
const actions = <M>(
  h: Html.H<M>,
  note: LocalNote,
  readOnly: boolean,
  threwAway: (event: { readonly id: string }) => M
) =>
  h.div
    .class("relative z-1 ml-auto flex h-4.25 flex-none items-center")
    .children(
      !readOnly &&
        h.div
          .class(
            "flex h-4.25 items-center pointer-fine:absolute pointer-fine:right-full bg-panel pointer-fine:pl-2 pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100"
          )
          .children(
            h.a
              .attrs({
                "aria-label": text.edit,
                href: AppRoute.EditNote.href({ params: { id: note.id } }),
                title: text.edit,
              })
              .class(
                // Where large text leaves little width, it would lie in the
                // middle of the card, where people press to open it.
                "grid size-9 @max-[15rem]:hidden place-items-center rounded-lg text-soft hover:bg-tint hover:text-fg"
              )
              .children(Icon(h, "pen")),
            // Text that could not be saved has no place in Trash.
            note.state._tag !== "Refused" &&
              TrashButton(h, {
                key: `trash-${note.id}`,
                onEmit: { ThrewAway: threwAway },
                props: {
                  collection: note.collection,
                  id: note.id,
                  look: "card",
                },
              })
          ),
      CopyButton(h, { key: note.id, props: { id: note.id, look: "card" } })
    );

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
  readOnly: boolean,
  pending: boolean,
  /** Its **Collection**. Nothing for the **Inbox**. */
  name: string | undefined,
  icon: IconName,
  color: string,
  /** Who sees it there, when that is anyone else. */
  words: string | undefined,
  focused: (id: string) => M,
  threwAway: (event: { readonly id: string }) => M
) => {
  const preview = previewOf(note);
  const { lines, span, title } = card;
  const meta = `card-${note.id}`;
  const refused = note.state._tag === "Refused";
  const status = (refused && text.notSaved) || (pending && text.pending);
  const shown = lines - title;
  return h.li
    .key(note.id)
    .attrs({
      "aria-posinset": `${card.index + 1}`,
      "aria-setsize": `${count}`,
    })
    .class(
      "group @container contain-strict absolute scroll-my-4 overflow-hidden rounded-xl border border-line/70 bg-panel px-4 pt-[0.8125rem] hover:border-control has-[>a:focus-visible]:outline-2 has-[>a:focus-visible]:outline-accent has-[>a:focus-visible]:-outline-offset-2"
    )
    .style({
      height: `${(lines + FRAME_LINES) * LINE - GAP}rem`,
      left: `${card.column * column}rem`,
      top: `${card.top * LINE}rem`,
      width: `${span * column - GAP}rem`,
    })
    .on("focusin", focused(note.id))
    .children(
      h.a
        .attrs({
          "aria-describedby": `${meta} ${meta}-who`,
          "aria-label": nameOf(preview),
          "data-card": note.id,
          href: AppRoute.ReadNote.href({ params: { id: note.id } }),
        })
        .class("absolute inset-0 z-1 rounded-xl outline-none"),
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
                status
                  ? h.b.class("font-semibold text-notice").children(status)
                  : name,
                (status || name !== undefined) && ", ",
                whenOf(note.editedAt)
              ),
            actions(h, note, readOnly, threwAway)
          ),
          // Who sees it has a line of its own, over the actions, so that none
          // of them ever cuts it.
          (words !== undefined || (!readOnly && note.held)) &&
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
    );
};
