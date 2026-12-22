import type { Actor } from "./actor.ts";
import type { Face } from "./face.ts";
import type { Ink } from "./ink.ts";
import type { Life } from "./life.ts";
import type { Role, Spot, SpotName } from "./places.ts";
import type { Reader } from "./reader.ts";

/** What a scene can use to move its own things around Pingo. */
export interface Crew {
  readonly actor: Actor;
  /** He belongs to another place now, and something will take him there. */
  readonly depart: (name: SpotName) => Spot | undefined;
  readonly face: Face;
  readonly height: () => number;
  /** Where he belongs now, and whether he is there already. */
  readonly here: () => { readonly landed: boolean; readonly spot: Spot } | null;
  readonly ink: Ink;
  readonly isWide: () => boolean;
  /** What lasts as long as this layout, and what it listens to. */
  readonly life: Life;
  /** Reads the places again, because the page changed. */
  readonly measure: () => void;
  readonly page: HTMLElement;
  readonly part: (name: string) => HTMLElement;
  readonly reader: Reader;
  /** Nothing carries him anymore: he goes where he belongs, from where he is. */
  readonly resume: () => void;
  /** How far down the page the top of the screen is. */
  readonly scroll: () => number;
  /** Sends him to where he belongs now, because a scene changed its mind. */
  readonly update: () => void;
}

/** What a scene does by itself. All of it can be left out. */
export interface Act {
  /** Another place for him than the one the scroll says, while it lasts. */
  readonly choose?: (next: Spot, spots: readonly Spot[]) => Spot | undefined;
  readonly onLand?: (spot: Spot) => void;
  /** He goes from one place to another. True when the scene takes him. */
  readonly onLeave?: (from: Spot | undefined, to: Spot) => boolean;
  /** Boxes that it remembers are somewhere else now. */
  readonly onMeasure?: () => void;
  /** The reader has stopped for a moment. */
  readonly onRest?: () => void;
  readonly onScroll?: () => void;
  /** Something else that he does in a place, for as long as it is so. */
  readonly roleAt?: (spot: Spot) => Role | undefined;
}

export const all = <Kind extends HTMLElement = HTMLElement>(
  root: ParentNode,
  selector: string
) => [...root.querySelectorAll<Kind>(selector)];
