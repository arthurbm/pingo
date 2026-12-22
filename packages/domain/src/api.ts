import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { CurrentBrowser } from "./browser.ts";
import { NoteId, NoteReceipt, NoteWrite, WriteRefused } from "./notes.ts";

/** The request carries no identity this deployment accepts. */
export class Unauthenticated extends Schema.TaggedError<Unauthenticated>()(
  "Unauthenticated",
  {},
  { httpApiStatus: 401 }
) {}

/** The HTTP contract. The web app derives its client from it. */
export const PingoApi = HttpApi.make("pingo").add(
  HttpApiGroup.make("browser")
    .add(
      HttpApiEndpoint.get("current", "/browser", {
        error: Unauthenticated,
        success: CurrentBrowser,
      })
    )
    .prefix("/api"),
  HttpApiGroup.make("notes")
    .add(
      HttpApiEndpoint.put("write", "/notes/:id", {
        error: [Unauthenticated, WriteRefused],
        params: { id: NoteId },
        payload: NoteWrite,
        success: NoteReceipt,
      })
    )
    .prefix("/api")
);
