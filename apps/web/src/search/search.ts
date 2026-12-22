import { Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { LeaveText } from "#way-back";

const SearchMessage = UiSchema.TaggedEnum({
  Asked: {},
  Closed: {},
});

/** Whether the search is open, for its button and window. The app hosts it once. */
export const Search = Component.define({
  message: SearchMessage,
  model: Schema.Struct({
    open: Schema.Boolean,
    /** Grows with each search, because each one starts empty. */
    turn: Schema.Number,
  }),
  name: "Search",
  shares: { receives: ["Asked", "Closed"], value: ({ model }) => model },
}).make({
  init: () => ({ open: false, turn: 0 }),
  update: {
    Asked: ($) =>
      $.model.open
        ? $.model
        : $.evolve({ open: true, turn: (turn) => turn + 1 }).run(
            LeaveText.make().pipe(Command.asNoop)
          ),
    Closed: ($) => $.evolve({ open: false }),
  },
});

export const search = SearchMessage;
