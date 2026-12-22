import type { Collection, WorkAccess, WorkRequest } from "@pingo/domain";
import { AccessHours, SIGN_IN_PATH } from "@pingo/domain";
import { Schema } from "effect";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { Icon } from "#icons";
import { MovingPingo } from "#mascot/face";
import { destinationOf, namesOf } from "#notes/destination";
import { bookOf, LiveNotes } from "#notes/live-notes";
import type { NoteBook } from "#notes/note-sync";
import { AppRoute } from "#routes";
import { TakeCursor } from "#take-cursor";
import { listOf, text, untilOf } from "#text";
import {
  AllowMessage,
  CreateFirst,
  Decide,
  FindRequest,
  Step,
} from "./decide-request.ts";
import { LeavesByTop } from "./leaves-by-top.ts";
import { nameOf } from "./list-browsers.ts";

const HOUR_MILLIS = 60 * 60 * 1000;
const MONTH = 720;
const DURATIONS: readonly AccessHours[] = [8, MONTH, 2160];

const look = {
  main: "min-h-12.5 flex-1 rounded-xl bg-solid px-4 font-semibold text-on disabled:opacity-70",
  plain:
    "min-h-12.5 rounded-xl bg-control px-5 font-semibold text-fg disabled:opacity-70",
  text: "text-pretty text-[0.9375rem] leading-5.5",
};

const digits = (typed = "") => typed.replaceAll(/\D/gu, "");

const accessOf = (
  [first, ...others]: readonly string[],
  hours: AccessHours
): WorkAccess | null =>
  first === undefined ? null : { collections: [first, ...others], hours };

/** What the computer would see from now on, in one sentence. */
const effectOf = (
  book: NoteBook,
  chosen: readonly string[],
  hours: AccessHours
) => {
  if (chosen.length === 0) {
    return text.chooseCollection;
  }
  const visible = Array.from(book.notes.values()).filter(
    ({ collection, draft }) =>
      !draft && collection !== null && chosen.includes(collection)
  );
  return text.nowVisible(
    visible.length,
    listOf(namesOf(book.collections, chosen)),
    untilOf(Date.now() + hours * HOUR_MILLIS)
  );
};

const titleOf = (step: typeof Step.Type) => {
  switch (step._tag) {
    case "Allowed":
      return text.allowDone;
    case "Deciding":
      return text.requestTitle(nameOf(step.request.browser));
    case "Gone":
      return text.requestGone;
    case "Refused":
      return text.accessRefused;
    default:
      return text.allowWork;
  }
};

/** Outside the router, which leaves this address to the browser. */
const signInFor = (request: string | null) =>
  request === null ? SIGN_IN_PATH : `${SIGN_IN_PATH}?request=${request}`;

type H = Html.H<typeof AllowMessage.Type>;

/** Which **Collections** the computer may see, and for how long. */
const choices = (
  h: H,
  collections: readonly Collection[],
  chosen: readonly string[],
  hours: AccessHours
) => [
  h.h3
    .class("mt-5 mb-1 font-semibold text-fg text-sm")
    .children(text.whatItSees),
  h.div.class("-mx-2.5").children(
    collections.map(({ id }) => {
      const { color, icon, name } = destinationOf(collections, id);
      const on = chosen.includes(id);
      return h.button
        .key(id)
        .attrs({ "aria-pressed": on ? "true" : "false", type: "button" })
        .class(
          "flex min-h-12 w-full items-center gap-3.5 rounded-xl px-2.5 text-left font-semibold text-fg hover:bg-tint active:scale-100"
        )
        .on("click", AllowMessage.ClickedToggle({ collection: id }))
        .children(
          h.span.class(color).children(Icon(h, icon)),
          h.span.class("min-w-0 flex-1 truncate").children(name),
          h.span
            .class(
              "grid size-6 flex-none place-items-center rounded-md border-[1.5px] [&_svg]:size-4",
              on ? "border-accent bg-solid text-on" : "border-soft"
            )
            .children(on && Icon(h, "check"))
        );
    })
  ),
  h.h3.class("mt-3 mb-2 font-semibold text-fg text-sm").children(text.howLong),
  h.div.class("flex gap-2").children(
    DURATIONS.map((duration) =>
      h.button
        .key(String(duration))
        .attrs({
          "aria-pressed": duration === hours ? "true" : "false",
          type: "button",
        })
        .class(
          "min-h-11 flex-1 rounded-xl px-2 font-semibold text-[0.9375rem] text-fg",
          duration === hours
            ? "bg-tint shadow-[inset_0_0_0_1.5px_var(--accent)]"
            : "bg-control"
        )
        .on("click", AllowMessage.ClickedHours({ hours: duration }))
        .children(text.accessHours[duration])
    )
  ),
];

/**
 * Lets a work computer in from a personal device: by the request in the QR code
 * it scanned, or by the code the person types.
 */
export const AllowWork = Html.component({
  message: AllowMessage,
  model: Schema.Struct({
    /** What the computer would see. Nothing until the person says so. */
    chosen: Schema.Array(Schema.String),
    hours: AccessHours,
    /** Why the last action did not work. */
    problem: Schema.String,
    step: Step,
  }),
  name: "AllowWork",
  props: Schema.Struct({
    /** Where its close button says it leads. */
    close: Schema.String,
    id: Schema.NullOr(Schema.String),
  }),
  queries: { book: { args: () => ({}), query: LiveNotes } },
})
  .make({
    init: ($) => {
      const { id } = $.props;
      const start = { chosen: [], hours: MONTH, problem: "" } as const;
      return id === null
        ? $.set({ ...start, step: Step.Code() })
        : $.set({ ...start, step: Step.Looking() }).run(
            FindRequest.make({ by: "id", value: id })
          );
    },
    update: {
      Answered: ($, { step }) => $.evolve({ problem: "", step }),
      ClickedCreate: ($) => $.evolve({ problem: "" }).run(CreateFirst.make()),
      ClickedDecide: ($, { access, id }) =>
        $.evolve({ problem: "" }).run(Decide.make({ access, id })),
      ClickedHours: ($, { hours }) => $.evolve({ hours }),
      ClickedLook: ($) =>
        $.props.id === null
          ? $.evolve({ step: Step.Code() })
          : $.evolve({ step: Step.Looking() }).run(
              FindRequest.make({ by: "id", value: $.props.id })
            ),
      ClickedToggle: ($, { collection }) =>
        $.evolve({
          chosen: (chosen) =>
            chosen.includes(collection)
              ? chosen.filter((id) => id !== collection)
              : [...chosen, collection],
        }),
      Created: ($) => $.model,
      Failed: ($, { words }) => $.evolve({ problem: words }),
      SubmittedCode: ($, { code }) =>
        code.length === 8
          ? $.evolve({ problem: "" }).run(
              FindRequest.make({ by: "code", value: code })
            )
          : $.evolve({ problem: text.requestNotFound }),
    },
    view: (h, { chosen: picked, hours, problem, step }) => {
      const book = bookOf(h.queries.book);
      const collections = book?.collections ?? [];
      // One of them may have been deleted on another device since.
      const chosen = picked.filter((id) =>
        collections.some((known) => known.id === id)
      );
      const busy =
        h.isRunning(FindRequest) ||
        h.isRunning(Decide) ||
        h.isRunning(CreateFirst);
      const said =
        problem !== "" &&
        h.p
          .attr("role", "alert")
          .class("mt-3 text-notice", look.text)
          .children(problem);
      const words = (what: string) =>
        h.p.attr("role", "status").class(look.text).children(what);
      const backToNotes = h.a
        .attr("href", AppRoute.Capture.href())
        .class("press mt-5 inline-flex items-center justify-center", look.plain)
        .children(text.backToNotes);

      const code = () => [
        words(text.allowCodeHint),
        h.form
          .on("submit", ({ fields }) =>
            AllowMessage.SubmittedCode({ code: digits(fields.code) })
          )
          .children(
            h.label.class("mt-4 block text-sm text-soft").children(
              text.allowCode,
              // Uncontrolled, as every field here. See `NoteField`.
              h.input
                .attrs({
                  autocomplete: "off",
                  inputmode: "numeric",
                  maxlength: "11",
                  name: "code",
                  placeholder: "0000 0000",
                  required: "",
                  type: "text",
                })
                .onMount(TakeCursor())
                .class(
                  "mt-1.75 h-13 w-full rounded-xl border border-line bg-panel px-3.5 font-bold text-2xl text-fg tabular-nums tracking-wider"
                )
            ),
            said,
            h.div
              .class("mt-3 flex")
              .children(
                h.button
                  .attr("type", "submit")
                  .disabled(busy)
                  .class(look.main)
                  .children(text.continueOn)
              )
          ),
      ];

      /** What there is to choose from, once this device knows it. */
      const options = () => {
        if (book && collections.length > 0) {
          return [
            ...choices(h, collections, chosen, hours),
            h.p
              .class("mt-4 text-notice", look.text)
              .children(effectOf(book, chosen, hours)),
          ];
        }
        if (!book?.complete) {
          return [
            h.p
              .attr("role", "status")
              .class("mt-5 text-soft")
              .children(text.connecting),
          ];
        }
        return [
          h.p.class("mt-5", look.text).children(text.createdCollections),
          h.div
            .class("mt-3 flex")
            .children(
              h.button
                .attr("type", "button")
                .disabled(busy)
                .class(look.plain)
                .on("click", AllowMessage.ClickedCreate())
                .children(text.createCollection(text.workCollection))
            ),
        ];
      };

      const deciding = ({ id, number }: WorkRequest) => {
        const access = accessOf(chosen, hours);
        return [
          h.div
            .class(
              "flex items-center justify-between gap-4 rounded-xl bg-panel px-3.5 py-2.5"
            )
            .children(
              h.span
                .class("max-w-52 text-sm text-soft leading-5")
                .children(text.requestNumber),
              h.b
                .class("font-bold text-3xl text-fg tabular-nums tracking-wider")
                .children(number)
            ),
          h.p.class("mt-3", look.text).children(text.allowInFront),
          ...options(),
          said,
          h.div.class("mt-4 flex gap-2.5").children(
            h.button
              .attr("type", "button")
              .disabled(busy)
              .class(look.plain)
              .on("click", AllowMessage.ClickedDecide({ access: null, id }))
              .children(text.refuse),
            h.button
              .attr("type", "button")
              .disabled(busy || access === null)
              .class(look.main)
              .on("click", AllowMessage.ClickedDecide({ access, id }))
              .children(text.allow)
          ),
        ];
      };

      const content = () => {
        switch (step._tag) {
          case "Code":
            return code();
          case "Deciding":
            return deciding(step.request);
          case "Allowed":
            return [
              // He nods as the plane takes the news to the computer.
              h.div
                .class("mb-3 -ml-2 size-18")
                .onMount(LeavesByTop())
                .children(
                  MovingPingo(h, h.id("nods"), {
                    part: "allowed",
                    plays: { gesture: "saved", turn: 1 },
                  })
                ),
              book &&
                words(
                  effectOf(book, step.access.collections, step.access.hours)
                ),
              backToNotes,
            ];
          case "Refused":
            return [backToNotes];
          case "Gone":
            return [words(text.requestGoneHint), backToNotes];
          case "SignedOut":
            return [
              words(text.requestSignIn),
              h.a
                .attrs({ href: signInFor(h.props.id), rel: "external" })
                .class(
                  "mt-5 inline-flex items-center justify-center",
                  look.plain
                )
                .children(text.signInAgain),
            ];
          case "Looking":
            return [words(text.connecting)];
          default:
            return [
              words(step.words),
              h.button
                .attr("type", "button")
                .class("mt-5", look.plain)
                .on("click", AllowMessage.ClickedLook())
                .children(text.tryAgain),
            ];
        }
      };

      return h.section
        .attr("aria-labelledby", h.id("title"))
        .class("flex min-h-0 flex-1 flex-col")
        .children(
          h.header
            .class(
              "flex min-h-15 flex-none items-center gap-3 pr-2.5 pl-5.5 md:mt-2 md:pr-4 md:pl-14"
            )
            .children(
              h.h2
                .id(h.id("title"))
                .class(
                  "min-w-0 text-balance font-bold text-fg text-xl leading-6"
                )
                .children(titleOf(step)),
              h.a
                .attrs({
                  "aria-label": h.props.close,
                  href: AppRoute.Capture.href(),
                })
                .class(
                  "ml-auto grid size-11.5 flex-none place-items-center rounded-xl text-text"
                )
                .children(Icon(h, "close"))
            ),
          h.div
            .class(
              "min-h-0 flex-1 overflow-y-auto px-5.5 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [scrollbar-color:var(--line)_transparent] [scrollbar-width:thin] md:px-14"
            )
            .children(
              h.div
                .key(step._tag)
                .class("max-w-110")
                .children(...content())
            )
        );
    },
  })
  .pipe(
    Component.provide([
      CreateFirst.layer,
      Decide.layer,
      FindRequest.layer,
      LiveNotes.layer,
    ])
  );
