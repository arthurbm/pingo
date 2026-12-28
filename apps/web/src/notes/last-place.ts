import { AppRoute, NEW_NOTE_PATH } from "#routes";

/** Away for this long, the phone goes back to the grid. */
const LONG_AGO_MILLIS = 15 * 60 * 1000;

/**
 * Where one pane fills the screen. A narrow window on a computer, or large text
 * there, is no phone.
 */
export const PHONE = "(width < 48rem) and (not (pointer: fine))";
const phone = matchMedia(PHONE);

/** When and where a person comes back. */
export interface Situation {
  readonly now: number;
  readonly onPhone: boolean;
}

export const situation = (now: number): Situation => ({
  now,
  onPhone: phone.matches,
});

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
  /**
   * `capture` is the grid, with the ID that the next **Note** gets. An app from
   * before kept it for the editor that it opened in.
   */
  readonly kind: "capture" | "edit" | "read";
  /** When the app was last in front of them. */
  readonly seenAt: number;
}

/**
 * What a person coming back finds: the grid, the same **Note**, or the same one
 * paused until they say whether to go on with it.
 */
export type Return = "ask" | "grid" | "resume";

type Left = Pick<LastPlace, "kind" | "seenAt">;

const isLongAgo = ({ kind, seenAt }: Left, { now, onPhone }: Situation) =>
  onPhone && kind === "edit" && now - seenAt >= LONG_AGO_MILLIS;

/**
 * The whole rule. A thought from after an absence, however short, may not
 * belong in a **Note** that a **Restricted Session** can see. Reading one
 * publishes nothing.
 */
export const returnTo = (
  left: Left,
  when: Situation,
  visibleAtWork: boolean
): Return => {
  if (isLongAgo(left, when)) {
    return "grid";
  }
  return visibleAtWork && left.kind === "edit" ? "ask" : "resume";
};

/** What the app shows first. */
export interface Opening {
  /** The ID of the next new **Note**. */
  readonly captureId: string;
  readonly path: string;
}

/**
 * Decides it from the address and what the last window left. Whether to ask is
 * up to `Whereabouts`, which hears who can see the **Note**.
 */
export const openingOf = (
  place: LastPlace | undefined,
  address: string,
  when: Situation
): Opening => {
  const captureId = crypto.randomUUID();
  const grid = AppRoute.Home.href();
  const editing = (id: string) => AppRoute.EditNote.href({ params: { id } });
  if (address === NEW_NOTE_PATH) {
    return { captureId, path: editing(captureId) };
  }
  if (!place || place.kind === "capture") {
    return { captureId, path: address };
  }
  if (isLongAgo(place, when)) {
    return { captureId, path: address === editing(place.id) ? grid : address };
  }
  // A computer opens on every note, and any other address was asked for.
  if (!when.onPhone || address !== grid) {
    return { captureId, path: address };
  }
  const params = { id: place.id };
  return {
    captureId,
    path:
      place.kind === "read"
        ? AppRoute.ReadNote.href({ params })
        : editing(place.id),
  };
};
