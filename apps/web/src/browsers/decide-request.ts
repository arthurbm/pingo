// biome-ignore-all lint/style/noExcessiveClassesPerFile: a command is one short class.
import { AccessHours, WorkAccess, WorkRequest } from "@pingo/domain";
import { Effect, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { collectionFailure, whyNot } from "#failure";
import { newCollection } from "#notes/destination";
import { NoteSync } from "#notes/note-sync";
import { Server } from "#server";
import { text } from "#text";
import { BrowsersTag } from "./list-browsers.ts";

/** What the person sees between the code and a computer that is in. */
export const Step = UiSchema.TaggedEnum({
  Allowed: { access: WorkAccess },
  /** For whoever could not scan the QR code. */
  Code: {},
  Deciding: { request: WorkRequest },
  /** Nobody knows about the request yet. It can be asked for again. */
  Failed: { words: Schema.String },
  Gone: {},
  Looking: {},
  Refused: {},
  /** The login expired. The request may still wait. */
  SignedOut: {},
});

export const AllowMessage = UiSchema.TaggedEnum({
  Answered: { step: Step },
  ClickedCreate: {},
  ClickedDecide: { access: Schema.NullOr(WorkAccess), id: Schema.String },
  ClickedHours: { hours: AccessHours },
  ClickedLook: {},
  ClickedToggle: { collection: Schema.String },
  Created: {},
  /** The step stays, and this says why. */
  Failed: { words: Schema.String },
  SubmittedCode: { code: Schema.String },
});

/** Finds a request by its ID, or by the code somebody typed. */
export class FindRequest extends Command.Service<FindRequest>()(
  "browsers/FindRequest",
  {
    args: { by: Schema.Literals(["code", "id"]), value: Schema.String },
    success: AllowMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.map(Server, ({ api }) => ({ by, value }) => {
      const answer = (step: typeof Step.Type) =>
        Effect.succeed<typeof AllowMessage.Type>(
          AllowMessage.Answered({ step })
        );
      const fail = (words: string) =>
        Effect.succeed<typeof AllowMessage.Type>(
          AllowMessage.Failed({ words })
        );
      return (
        by === "id"
          ? api.browsers.request({ params: { id: value } })
          : api.browsers.findRequest({ payload: { code: value } })
      ).pipe(
        Effect.timeout("15 seconds"),
        Effect.map((request) =>
          AllowMessage.Answered({ step: Step.Deciding({ request }) })
        ),
        Effect.catchTag("Unauthenticated", () => answer(Step.SignedOut())),
        Effect.catchTag(["RequestGone", "SchemaError"], () =>
          by === "id" ? answer(Step.Gone()) : fail(text.requestNotFound)
        ),
        Effect.catch((error) => {
          const words = whyNot(error);
          return by === "id" ? answer(Step.Failed({ words })) : fail(words);
        })
      );
    })
  );
}

export class Decide extends Command.Service<Decide>()("browsers/Decide", {
  args: { access: Schema.NullOr(WorkAccess), id: Schema.String },
  invalidates: () => [BrowsersTag],
  success: AllowMessage,
}) {
  static readonly layer = this.toLayer(
    Effect.map(Server, ({ api }) => ({ access, id }) => {
      const params = { id };
      return (
        access
          ? api.browsers.approve({ params, payload: access })
          : api.browsers.refuse({ params })
      ).pipe(
        Effect.timeout("15 seconds"),
        Effect.as(
          AllowMessage.Answered({
            step: access ? Step.Allowed({ access }) : Step.Refused(),
          })
        ),
        Effect.catchTag("RequestGone", () =>
          Effect.succeed(AllowMessage.Answered({ step: Step.Gone() }))
        ),
        Effect.catch((error) =>
          Effect.succeed(AllowMessage.Failed({ words: whyNot(error) }))
        )
      );
    })
  );
}

/** Makes the first **Collection**, which is where work can look. */
export class CreateFirst extends Command.Service<CreateFirst>()(
  "browsers/CreateFirst",
  { success: AllowMessage }
) {
  static readonly layer = this.toLayer(
    Effect.map(NoteSync, (sync) => () => {
      const wanted = newCollection(text.workCollection);
      return (
        wanted ? sync.createCollection(wanted) : Effect.fail("Failed" as const)
      ).pipe(
        Effect.as(AllowMessage.Created()),
        Effect.catch((reason) =>
          Effect.succeed(
            AllowMessage.Failed({ words: collectionFailure(reason) })
          )
        )
      );
    })
  );
}
