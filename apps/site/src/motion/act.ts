import type { Actor } from "./actor.ts";
import type { Face } from "./face.ts";
import type { Point } from "./path.ts";
import type { Spot } from "./places.ts";

/** What a scene can use to move its own things around Pingo. */
export interface Crew {
  readonly actor: Actor;
  /** He belongs to another place now, and something will take him there. */
  readonly depart: (name: string) => Spot | undefined;
  readonly face: Face;
  readonly height: () => number;
  /** Where he belongs now, and whether he is there already. */
  readonly here: () => { readonly landed: boolean; readonly spot: Spot } | null;
  readonly isWide: () => boolean;
  /** Reads the places again, because the page changed. */
  readonly measure: () => void;
  readonly on: <Kind extends keyof HTMLElementEventMap>(
    target: EventTarget,
    kind: Kind,
    listen: (event: HTMLElementEventMap[Kind]) => void
  ) => void;
  readonly page: HTMLElement;
  readonly part: (name: string) => HTMLElement;
  /** How far down the page the top of the screen is. */
  readonly scroll: () => number;
  readonly toPage: (x: number, y: number) => Point;
  /** Where a point of the screen is in the page. */
  readonly update: () => void;
}

/** What a scene does by itself. All of it can be left out. */
export interface Act {
  /** Another place for him than the one the scroll says, while it lasts. */
  readonly choose?: (next: Spot, spots: readonly Spot[]) => Spot | undefined;
  readonly onLand?: (spot: Spot) => void;
  /** He goes from one place to another. True when the scene takes him. */
  readonly onLeave?: (from: Spot | undefined, to: Spot) => boolean;
  readonly onScroll?: () => void;
  readonly stop?: () => void;
}

export const all = <Kind extends HTMLElement = HTMLElement>(
  root: ParentNode,
  selector: string
) => [...root.querySelectorAll<Kind>(selector)];
