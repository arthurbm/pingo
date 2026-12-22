import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import {
  ApprovedBrowser,
  CurrentBrowser,
  TooManyAttempts,
  Unapproved,
  Unauthenticated,
} from "./browser.ts";
import { CollectionId, NewCollection } from "./collections.ts";
import {
  Note,
  NoteId,
  NoteReceipt,
  NoteStateChange,
  NotesToErase,
  NoteWrite,
  WriteRefused,
} from "./notes.ts";
import {
  AccessNotAllowed,
  RequestGone,
  WorkAccess,
  WorkCode,
  WorkRequest,
  WorkRequestId,
} from "./work.ts";

/** The HTTP contract. The web app derives its client from it. */
export const PingoApi = HttpApi.make("pingo")
  .add(
    HttpApiGroup.make("notes")
      .add(
        HttpApiEndpoint.put("write", "/notes/:id", {
          error: [Unauthenticated, Unapproved, WriteRefused],
          params: { id: NoteId },
          payload: NoteWrite,
          success: NoteReceipt,
        })
      )
      .add(
        /** Answers with the **Note** as it is now, wherever it is. */
        HttpApiEndpoint.put("changeState", "/notes/:id/state", {
          error: [Unauthenticated, Unapproved, WriteRefused],
          params: { id: NoteId },
          payload: NoteStateChange,
          success: Note,
        })
      )
      .add(
        /** Only from **Trash**, and only for a personal browser. */
        HttpApiEndpoint.post("erase", "/trash/erase", {
          error: [Unauthenticated, Unapproved],
          payload: NotesToErase,
          success: Schema.Void,
        })
      )
      .prefix("/api")
  )
  .add(
    HttpApiGroup.make("collections")
      .add(
        /** Repeating it changes nothing. Only for a trusted browser. */
        HttpApiEndpoint.put("create", "/:id", {
          error: [Unauthenticated, Unapproved],
          params: { id: CollectionId },
          payload: NewCollection,
          success: Schema.Void,
        })
      )
      .prefix("/api/collections")
  )
  .add(
    HttpApiGroup.make("browser")
      .add(
        HttpApiEndpoint.get("current", "/", {
          error: Unauthenticated,
          success: CurrentBrowser,
        })
      )
      .add(
        /**
         * Makes this one of the owner's personal browsers, because Google
         * vouched for the person. Repeating it changes nothing.
         */
        HttpApiEndpoint.post("enter", "/entry", {
          error: [Unauthenticated, Unapproved],
          success: CurrentBrowser,
        })
      )
      .prefix("/api/browser")
  )
  .add(
    /** The owner's browsers. Only a personal one may use these. */
    HttpApiGroup.make("browsers")
      .add(
        HttpApiEndpoint.get("list", "/", {
          error: [Unauthenticated, Unapproved],
          success: Schema.Array(ApprovedBrowser),
        })
      )
      .add(
        /** Ends the access of another browser. Ending this one is signing out. */
        HttpApiEndpoint.delete("end", "/:id", {
          error: [Unauthenticated, Unapproved],
          params: { id: Schema.String },
          success: Schema.Void,
        })
      )
      .add(
        /** Ends the access of every other browser. */
        HttpApiEndpoint.post("endOthers", "/end-others", {
          error: [Unauthenticated, Unapproved],
          success: Schema.Void,
        })
      )
      .add(
        /** This browser was told of everyone who arrived until then. */
        HttpApiEndpoint.post("seeArrivals", "/arrivals/seen", {
          error: [Unauthenticated, Unapproved],
          payload: Schema.Struct({ until: Schema.Number }),
          success: Schema.Void,
        })
      )
      .add(
        /** What a scanned QR code asks for. */
        HttpApiEndpoint.get("request", "/requests/:id", {
          error: [Unauthenticated, Unapproved, RequestGone],
          params: { id: WorkRequestId },
          success: WorkRequest,
        })
      )
      .add(
        /** The same request, by the code that the work computer shows. */
        HttpApiEndpoint.post("findRequest", "/requests/find", {
          error: [Unauthenticated, Unapproved, RequestGone, TooManyAttempts],
          payload: Schema.Struct({ code: WorkCode }),
          success: WorkRequest,
        })
      )
      .add(
        HttpApiEndpoint.post("approve", "/requests/:id/approval", {
          error: [Unauthenticated, Unapproved, RequestGone, AccessNotAllowed],
          params: { id: WorkRequestId },
          payload: WorkAccess,
          success: Schema.Void,
        })
      )
      .add(
        HttpApiEndpoint.post("refuse", "/requests/:id/refusal", {
          error: [Unauthenticated, Unapproved, RequestGone],
          params: { id: WorkRequestId },
          success: Schema.Void,
        })
      )
      .prefix("/api/browsers")
  );
