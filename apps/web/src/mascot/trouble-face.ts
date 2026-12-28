import type { Gesture } from "@pingo/mascot";
import type { Trouble } from "#notes/note-trouble";

/** How Pingo shows what the words beside him say. */
export const faceOf: Record<NonNullable<Trouble>, Gesture> = {
  atRisk: "blocked",
  refused: "blocked",
  slow: "working",
  unreachable: "waiting",
};
