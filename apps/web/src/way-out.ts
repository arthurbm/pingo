import { Effect, Layer, Schema } from "effect";
import { Command, Router } from "effect/ui";
import { AppRoute } from "#routes";
import { goBackTo, pathBehind } from "#steps-back";
import { text } from "#text";

/**
 * Closing something goes back to where it was opened from, instead of adding
 * one more step. So the Back button of a phone leaves the app from the grid, and
 * never opens again what a person just closed.
 */

/** With nothing to go back to, it takes the place of what closes. */
const leaveTo = (router: Router.Router, to: string) =>
  Effect.suspend(() =>
    goBackTo(to)
      ? Effect.void
      : Effect.asVoid(router.navigate(to, { replace: true }))
  );

/** Closes what is open and shows what is at this address. */
export class Leave extends Command.Service<Leave>()("app/Leave", {
  args: { to: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Router.Router,
      (router) =>
        ({ to }) =>
          leaveTo(router, to)
    )
  );
}

/** The list that a **Note** was opened from. `null` is the grid. */
export const ListBehind = Schema.NullOr(Schema.Literals(["Archive", "Trash"]));
type ListBehind = typeof ListBehind.Type;

/** The list that is on screen. */
export const listOn = ({ _tag }: typeof AppRoute.Type): ListBehind =>
  _tag === "Archive" || _tag === "Trash" ? _tag : null;

/** For a page that was loaded again, which only has the browser to ask. */
export const listBehind = (): ListBehind => {
  switch (pathBehind()) {
    case AppRoute.Archive.href():
      return "Archive";
    case AppRoute.Trash.href():
      return "Trash";
    default:
      return null;
  }
};

/**
 * Where closing a **Note** leads: to the notes, whether it was being read or
 * written, or to the list it was opened from.
 */
export const wayBack = (list: ListBehind) => {
  switch (list) {
    case "Archive":
      return { href: AppRoute.Archive.href(), label: text.backToArchive };
    case "Trash":
      return { href: AppRoute.Trash.href(), label: text.backToTrash };
    default:
      return { href: AppRoute.Notes.href(), label: text.backToNotes };
  }
};

/** Marks a link that closes what it is in. */
export const wayOut = { "data-way-out": "" };

/** Makes every link with `wayOut` go back, for as long as the app is open. */
export const followWaysOut = Layer.effectDiscard(
  Effect.gen(function* () {
    const router = yield* Router.Router;
    const onClick = (event: MouseEvent) => {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[data-way-out]")
          : null;
      const plain =
        event.button === 0 &&
        !(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey);
      if (link && plain) {
        event.preventDefault();
        Effect.runSync(leaveTo(router, link.pathname));
      }
    };
    const early = { capture: true };
    yield* Effect.acquireRelease(
      Effect.sync(() => addEventListener("click", onClick, early)),
      () => Effect.sync(() => removeEventListener("click", onClick, early))
    );
  })
);
