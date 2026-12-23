import type { Gesture } from "@pingo/mascot";
import { gestureNames } from "@pingo/mascot";
import { Effect, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { PingoFace } from "#pingo";
import { pingo } from "./pingo.ts";

const gesture = Schema.Literals(gestureNames);

const Face = Mount.makeStream(
  "PingoFace",
  {
    args: {
      follows: Schema.Boolean,
      ground: Schema.Boolean,
      holds: Schema.NullOr(gesture),
      idles: Schema.Literals(["first", "never", "spare"]),
      part: Schema.String,
      plays: Schema.NullOr(Schema.Struct({ gesture, turn: Schema.Number })),
      quietly: Schema.Boolean,
      shown: Schema.Boolean,
    },
  },
  (node: HTMLElement, { plays: _, ...first }, changes) =>
    Stream.unwrap(
      Effect.acquireRelease(
        Effect.sync(() =>
          pingo.mount(node, {
            ...first,
            // In a scene he may fly past the edge, and it is still there.
            scene: node.closest("[data-pingo-scene]"),
            still: "given",
          })
        ),
        (face) => Effect.sync(face.dispose)
      ).pipe(
        Effect.map((face) => {
          let played = 0;
          return changes.pipe(
            Stream.tap(({ plays, ...next }) =>
              Effect.sync(() => {
                face.change(next);
                if (plays && plays.turn !== played) {
                  played = plays.turn;
                  face.play(plays.gesture);
                }
              })
            ),
            Stream.drain
          );
        })
      )
    )
);

/** What one Pingo on the page does. */
export interface FaceOptions {
  /** Whether his eyes follow a mouse while he idles. Never in a header. */
  readonly follows?: boolean;
  /** Whether he stands on something, and so has a shadow. Large scenes only. */
  readonly ground?: boolean;
  /** Something that is so for a while: he shows it once and holds the pose. */
  readonly holds?: Gesture | null;
  /**
   * Whether he idles: `first` in a scene of his own, `spare` only while no
   * scene does, and by default never.
   */
  readonly idles?: "first" | "never" | "spare";
  /** The place he is in. Copies in one place show the same moment. */
  readonly part: string;
  /** Something that just happened. Each new number plays it again. */
  readonly plays?: { readonly gesture: Gesture; readonly turn: number } | null;
  /** Whether he only takes the pose of what he holds, without a gesture. */
  readonly quietly?: boolean;
  /** False in a pane that keeps its place out of sight. */
  readonly shown?: boolean;
}

/**
 * Pingo's face, at the size of its parent. It appears still and starts to move
 * when `pingo.startMotion` has loaded the rest. `gradientId` is unique on the page.
 */
export const MovingPingo = <M>(
  h: Html.H<M>,
  gradientId: string,
  {
    follows = false,
    ground = false,
    holds = null,
    idles = "never",
    part,
    plays = null,
    quietly = false,
    shown = true,
  }: FaceOptions
) =>
  h.span
    .class("relative block aspect-square w-full")
    .children(
      h.span
        .attrs({ "aria-hidden": "true", "data-pingo": part })
        .class("peer absolute inset-0")
        .onMount(
          Face({ follows, ground, holds, idles, part, plays, quietly, shown })
        ),
      h.span
        .class("block peer-data-live:invisible")
        .children(PingoFace(h, gradientId))
    );
