import type { Note } from "@pingo/domain";
import { Unapproved } from "@pingo/domain";
import { Context, Effect, Layer } from "effect";
import { Browsers } from "./browsers.ts";

/** What one **Session** may do with **Notes**. */
export interface NoteAccess {
  readonly mayRead: (note: Note) => boolean;
  /** `undefined` asks about creating one. */
  readonly mayWrite: (saved: Note | undefined) => boolean;
  /** Whether it is a trusted personal browser, which may keep notes offline. */
  readonly personal: boolean;
}

const everything: NoteAccess = {
  mayRead: () => true,
  mayWrite: () => true,
  personal: true,
};

/**
 * The one place that decides what a **Session** may read and write. Every
 * snapshot, write and broadcast asks again, so a changed permission applies to
 * the next message of a connection that is already open.
 */
export class Access extends Context.Service<
  Access,
  {
    readonly of: (session: string) => Effect.Effect<NoteAccess, Unapproved>;
  }
>()("pingo/Access") {
  /** A trusted browser sees everything, and any other nothing at all. */
  static readonly layer = Layer.effect(
    Access,
    Effect.map(Browsers, (browsers) => ({
      of: Effect.fn("Access.of")(function* (session) {
        return (yield* browsers.isTrusted(session))
          ? everything
          : yield* new Unapproved();
      }),
    }))
  );
}
