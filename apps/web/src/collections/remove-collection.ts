import type { ApprovedBrowser } from "@pingo/domain";
import { Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { askFirst } from "#ask-first";
import { ListBrowsers, nameOf } from "#browsers/list-browsers";
import { isInFocus } from "#focus/focus";
import { bookOf, LiveNotes } from "#notes/live-notes";
import { listOf, text } from "#text";
import { Toast, toast } from "#toast";
import { RemoveCollectionNow } from "./remove-collection-now.ts";

const RemoveMessage = UiSchema.TaggedEnum({
  Answered: { problem: Schema.NullOr(Schema.String) },
  /** The sheet is gone. */
  Closed: {},
  Confirmed: {},
  RequestedClose: {},
});
const RemoveEvents = UiSchema.TaggedEnum({
  Closed: { removed: Schema.Boolean },
});

/** What each work browser loses with a **Collection**, in words. */
const lossesOf = (browsers: readonly ApprovedBrowser[], id: string) => {
  const narrowed: string[] = [];
  const ended: string[] = [];
  for (const { access, browser } of browsers) {
    if (access._tag === "Restricted" && access.collections.includes(id)) {
      (access.collections.length > 1 ? narrowed : ended).push(nameOf(browser));
    }
  }
  return [
    narrowed.length > 0 &&
      text.browsersLoseIt(listOf(narrowed), narrowed.length),
    ended.length > 0 && text.browsersEnd(listOf(ended), ended.length),
  ].filter((words) => words !== false);
};

/**
 * Asks before deleting a **Collection**: how many **Notes** it has and which
 * work browsers lose it. Until the server says which, nobody can confirm.
 * Mounting it opens the sheet, and `Closed` says that it may go.
 */
export const RemoveCollection = Html.component({
  events: RemoveEvents,
  message: RemoveMessage,
  model: Schema.Struct({
    /** How many **Notes** went back to the **Inbox** with it. */
    count: Schema.Number,
    done: Schema.Boolean,
    open: Schema.Boolean,
    /** Why the last try failed, if it did. */
    problem: Schema.NullOr(Schema.String),
  }),
  name: "RemoveCollection",
  props: Schema.Struct({ id: Schema.String, name: Schema.String }),
  queries: {
    book: { args: () => ({}), query: LiveNotes },
    browsers: { args: () => ({}), query: ListBrowsers },
  },
})
  .make({
    init: () => ({ count: 0, done: false, open: true, problem: null }),
    update: {
      Answered: ($, { problem }) =>
        problem === null
          ? $.evolve({ done: true, open: false }).send(
              Toast,
              toast.Said({
                mood: "serious",
                words: text.collectionDeleted($.model.count),
              })
            )
          : $.evolve({ problem }),
      Closed: ($) => $.emit(RemoveEvents.Closed({ removed: $.model.done })),
      Confirmed: ($) =>
        $.evolve({
          count: countIn(bookOf($.queries.book), $.props.id),
          problem: null,
        }).run(
          RemoveCollectionNow.make({ id: $.props.id }).pipe(
            Command.map((problem) => RemoveMessage.Answered({ problem }))
          )
        ),
      RequestedClose: ($) => $.evolve({ open: false }),
    },
    view: (h, { open, problem }) => {
      const { id, name } = h.props;
      const book = bookOf(h.queries.book);
      const known =
        book?.complete === true && AsyncResult.isSuccess(h.queries.browsers);
      const losses = AsyncResult.match(h.queries.browsers, {
        onFailure: () => [text.browsersUnknown],
        onInitial: () => [text.browsersChecking],
        onSuccess: ({ value }) => lossesOf(value, id),
      });
      return askFirst(h, {
        action: text.delete,
        busy: !known || h.isRunning(RemoveCollectionNow),
        cancelled: RemoveMessage.RequestedClose(),
        closed: RemoveMessage.Closed(),
        confirmed: RemoveMessage.Confirmed(),
        open,
        problem,
        question: {
          details: [
            book?.complete && text.collectionNotes(countIn(book, id)),
            h.span
              .attr("role", "status")
              .class("mt-1.5 block text-notice empty:hidden")
              .children(losses.join(" ")),
          ],
          title: text.deleteCollectionTitle(name),
        },
      });
    },
  })
  .pipe(
    Component.provide([
      ListBrowsers.layer,
      LiveNotes.layer,
      RemoveCollectionNow.layer,
    ])
  );

/** How many **Notes** a person finds there. */
export const countIn = (
  book: ReturnType<typeof bookOf>,
  id: string
): number => {
  let count = 0;
  for (const note of book?.notes.values() ?? []) {
    count += isInFocus({ collection: id }, note) && !note.draft ? 1 : 0;
  }
  return count;
};
