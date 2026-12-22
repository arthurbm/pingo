import { AppRoute } from "#routes";

/** Away for this long, the phone starts a new private **Note**. */
const FRESH_AFTER_MILLIS = 15 * 60 * 1000;

/** The layout where one pane fills the screen. Matches Tailwind's `max-md`. */
const phone = matchMedia("(width < 48rem)");

/** What the rule for coming back depends on, as of now. */
export const situation = () => ({ now: Date.now(), onPhone: phone.matches });

export interface Caret {
  readonly end: number;
  readonly field: "body" | "title";
  /** How far the text was scrolled. */
  readonly scroll: number;
  readonly start: number;
}

/** The **Note** a person had open and where they were in it. */
export interface LastPlace {
  readonly caret: Caret | undefined;
  readonly id: string;
  /** `capture` is the opening editor. `edit` and `read` came from the list. */
  readonly kind: "capture" | "edit" | "read";
  /** When the app was last in front of them. */
  readonly seenAt: number;
}

/**
 * What a person coming back finds. Asking first, for a **Note** that a
 * **Restricted Session** can see, would be a third answer here.
 */
export type Return = "fresh" | "resume";

export const returnTo = (
  { kind, seenAt }: Pick<LastPlace, "kind" | "seenAt">,
  { now, onPhone }: { readonly now: number; readonly onPhone: boolean }
): Return =>
  onPhone && kind !== "read" && now - seenAt >= FRESH_AFTER_MILLIS
    ? "fresh"
    : "resume";

/** What the app shows first. */
export interface Opening {
  /** The **Note** of the opening editor. */
  readonly captureId: string;
  readonly path: string;
}

/** Decides it from the address and what the last window left. */
export const openingOf = (
  place: LastPlace | undefined,
  address: string,
  when: { readonly now: number; readonly onPhone: boolean }
): Opening => {
  const captureId = crypto.randomUUID();
  const start = AppRoute.Capture.href();
  if (!place) {
    return { captureId, path: address };
  }
  const reading = AppRoute.ReadNote.href({ params: { id: place.id } });
  if (address === reading) {
    return { captureId, path: address };
  }
  if (returnTo(place, when) === "fresh") {
    return { captureId, path: start };
  }
  if (place.kind === "capture") {
    return { captureId: place.id, path: address };
  }
  const editing = AppRoute.EditNote.href({ params: { id: place.id } });
  const there = place.kind === "read" ? reading : editing;
  return { captureId, path: address === start ? there : address };
};
