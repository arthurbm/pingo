import { Effect, Schema } from "effect";
import { Command, Router } from "effect/ui";
import { AppRoute } from "#routes";
import { text } from "#text";

/**
 * Closing something goes back to where it was opened from, instead of adding
 * one more step. So the Back button of a phone leaves the app from the grid, and
 * never opens again what a person just closed.
 */

/** The grid has two addresses. */
const isGrid = (path: string) =>
  path === AppRoute.Home.href() || path === AppRoute.Notes.href();
const isSame = (a: string, b: string) => a === b || (isGrid(a) && isGrid(b));

/**
 * How many steps ago this page was last at this address. Nothing where it never
 * was, or in a browser that does not say.
 */
const stepsTo = (path: string): number | undefined => {
  const { navigation } = window;
  const here = navigation?.currentEntry?.index;
  if (here === undefined) {
    return;
  }
  const before = navigation.entries().slice(0, here);
  const at = before.findLastIndex(
    // Another page there would load the app again.
    ({ sameDocument, url }) =>
      sameDocument && url !== null && isSame(new URL(url).pathname, path)
  );
  return at < 0 ? undefined : here - at;
};

/** Closes what is open and shows what is at this address. */
export class Leave extends Command.Service<Leave>()("app/Leave", {
  args: { to: Schema.String },
}) {
  static readonly layer = this.toLayer(
    Effect.map(Router.Router, (router) => ({ to }) => {
      const steps = stepsTo(to);
      return steps === undefined
        ? Effect.asVoid(router.navigate(to, { replace: true }))
        : Effect.sync(() => history.go(-steps));
    })
  );
}

/**
 * Where closing a **Note** leads: to the notes, whether it was being read or
 * written, or to the archive if it was opened from there.
 */
export const wayBack = (fromArchive: boolean) =>
  fromArchive
    ? { href: AppRoute.Archive.href(), label: text.backToArchive }
    : { href: AppRoute.Notes.href(), label: text.backToNotes };

/** Marks a link that closes what it is in. */
export const wayOut = { "data-way-out": "" };

/** Makes every link with `wayOut` go back, for as long as the page is open. */
export const followWaysOut = () => {
  addEventListener(
    "click",
    (event) => {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[data-way-out]")
          : null;
      const plain =
        event.button === 0 &&
        !(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey);
      const steps = link && plain ? stepsTo(link.pathname) : undefined;
      if (steps !== undefined) {
        event.preventDefault();
        history.go(-steps);
      }
    },
    { capture: true }
  );
};
