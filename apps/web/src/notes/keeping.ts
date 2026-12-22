import { Effect, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { pingo } from "#mascot/pingo";
import { Deliveries } from "./deliveries.ts";
import type { NoteBook } from "./note-sync.ts";
import { isPending, NoteSync } from "./note-sync.ts";

/** The paper plane is close enough to landing for the mark to answer it. */
const LANDING_MILLIS = 340;
/** Without an answer by then, the honest word is pending. */
const ANSWER_MILLIS = 2000;

/** How a new **Note** was asked for. Only a tap sends the paper plane. */
export const NewNoteBy = Schema.Literals(["keys", "tap"]);

const KeepingMessage = UiSchema.TaggedEnum({
  Answered: { by: NewNoteBy, outcome: Schema.Literals(["kept", "pending"]) },
  /** Everything that had to wait for a connection got to the server. */
  Delivered: { notes: Schema.Number },
  Expired: {},
  LeftNote: { by: NewNoteBy, id: Schema.String },
});

/** `undefined` while the answer is on its way. */
const outcomeOf = (book: NoteBook, id: string) => {
  if (book.trash.has(id)) {
    return "kept" as const;
  }
  const note = book.notes.get(id);
  if (note?.state._tag === "Confirmed") {
    return "kept" as const;
  }
  return note && (note.state._tag === "Refused" || isPending(book, note))
    ? ("pending" as const)
    : undefined;
};

/** Waits for the server to confirm a **Note**, or to be out of reach. */
export class AwaitAnswer extends Command.Service<AwaitAnswer>()(
  "notes/AwaitAnswer",
  {
    args: { by: NewNoteBy, id: Schema.String },
    mode: "switch",
    success: KeepingMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      NoteSync,
      (sync) =>
        ({ by, id }) =>
          Effect.sleep(by === "tap" ? LANDING_MILLIS : 0).pipe(
            Effect.andThen(
              sync.changes.pipe(
                Stream.map((book) => outcomeOf(book, id)),
                Stream.filter((outcome) => outcome !== undefined),
                Stream.runHead
              )
            ),
            Effect.timeoutOption(ANSWER_MILLIS),
            Effect.map((answer) =>
              KeepingMessage.Answered({
                by,
                outcome:
                  answer._tag === "Some" && answer.value._tag === "Some"
                    ? answer.value.value
                    : "pending",
              })
            )
          )
    )
  );
}

const Expire = Command.make("ExpireKeeping", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("1.8 seconds"), KeepingMessage.Expired())
);

/** He nods for what the server confirmed, and only for that. */
const Nod = Command.make("PingoNods", {}, () =>
  Effect.sync(() => pingo.play("header", "saved"))
)
  .make()
  .pipe(Command.asNoop);

/**
 * What became of the **Note** a person just left with **+**, or of the ones
 * that had to wait. The app hosts it once. The editor never waits for it.
 */
export const Keeping = Component.define({
  message: KeepingMessage,
  model: Schema.Struct({
    /** Grows with each paper plane. */
    flight: Schema.Number,
    /** How many **Notes** the outcome is about. */
    notes: Schema.Number,
    outcome: Schema.NullOr(Schema.Literals(["kept", "pending"])),
  }),
  name: "Keeping",
  queries: {
    delivery: {
      args: () => ({}),
      onChange: (result) =>
        AsyncResult.isSuccess(result)
          ? KeepingMessage.Delivered({ notes: result.value.notes })
          : undefined,
      query: Deliveries,
    },
  },
  shares: { receives: ["LeftNote"], value: ({ model }) => model },
}).make({
  init: () => ({ flight: 0, notes: 1, outcome: null }),
  update: {
    // Without a tap there was no plane, so the mark says it all.
    Answered: ($, { by, outcome }) => {
      const next = $.evolve({ notes: 1, outcome }).run(Expire.make());
      return by === "tap" && outcome === "kept" ? next.run(Nod) : next;
    },
    Delivered: ($, { notes }) =>
      $.evolve({ notes, outcome: "kept" }).run(Expire.make(), Nod),
    Expired: ($) => $.evolve({ outcome: null }),
    LeftNote: ($, { by, id }) =>
      $.evolve({
        flight: (flight) => (by === "tap" ? flight + 1 : flight),
        outcome: null,
      }).run(AwaitAnswer.make({ by, id })),
  },
});

export const keeping = KeepingMessage;
