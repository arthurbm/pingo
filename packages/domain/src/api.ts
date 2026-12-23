import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import {
  ApprovedBrowser,
  CurrentBrowser,
  TooManyAttempts,
  Unapproved,
  Unauthenticated,
} from "./browser.ts";
import {
  CollectionChange,
  CollectionGone,
  CollectionId,
  CollectionsFull,
  NewCollection,
} from "./collections.ts";
import { OwnerExport } from "./export.ts";
import {
  LabelGone,
  LabelName,
  LabelRename,
  LabelTaken,
  NoteLabelChange,
} from "./labels.ts";
import {
  Note,
  NoteId,
  NoteReceipt,
  NoteStateChange,
  NotesToErase,
  NoteWrite,
  PinPlace,
  Pins,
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

/** What the Worker may answer to any request, before it reaches the owner. */
const Refused = [Unauthenticated, TooManyAttempts] as const;

/** The HTTP contract. The web app derives its client from it. */
export const PingoApi = HttpApi.make("pingo")
  .add(
    HttpApiGroup.make("notes")
      .add(
        HttpApiEndpoint.put("write", "/notes/:id", {
          error: [...Refused, Unapproved, WriteRefused],
          params: { id: NoteId },
          payload: NoteWrite,
          success: NoteReceipt,
        })
      )
      .add(
        /**
         * Answers with the **Note** as it is now, wherever it is. A **Restricted
         * Session** only gets it to **Trash**, and what it could last read.
         */
        HttpApiEndpoint.put("changeState", "/notes/:id/state", {
          error: [...Refused, Unapproved, WriteRefused],
          params: { id: NoteId },
          payload: NoteStateChange,
          success: Note,
        })
      )
      .add(
        /** Answers with the **Note** as it is now. */
        HttpApiEndpoint.put("label", "/notes/:id/labels", {
          error: [...Refused, Unapproved, WriteRefused],
          params: { id: NoteId },
          payload: NoteLabelChange,
          success: Note,
        })
      )
      .add(
        /** Pins a **Note**, or moves its pin. Only for a personal browser. */
        HttpApiEndpoint.put("pin", "/pins/:id", {
          error: [...Refused, Unapproved, WriteRefused],
          params: { id: NoteId },
          payload: PinPlace,
          success: Pins,
        })
      )
      .add(
        /** Repeating it changes nothing. Only for a personal browser. */
        HttpApiEndpoint.delete("unpin", "/pins/:id", {
          error: [...Refused, Unapproved],
          params: { id: NoteId },
          success: Pins,
        })
      )
      .add(
        /** Only from **Trash**, and only for a personal browser. */
        HttpApiEndpoint.post("erase", "/trash/erase", {
          error: [...Refused, Unapproved],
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
          error: [...Refused, Unapproved, CollectionsFull],
          params: { id: CollectionId },
          payload: NewCollection,
          success: Schema.Void,
        })
      )
      .add(
        /** Repeating it changes nothing. Only for a personal browser. */
        HttpApiEndpoint.patch("change", "/:id", {
          error: [...Refused, Unapproved, CollectionGone],
          params: { id: CollectionId },
          payload: CollectionChange,
          success: Schema.Void,
        })
      )
      .add(
        /**
         * Deletes it and ends every access through it. Its **Notes** stay, in
         * the **Inbox**. Repeating it changes nothing. Only for a personal
         * browser.
         */
        HttpApiEndpoint.delete("remove", "/:id", {
          error: [...Refused, Unapproved],
          params: { id: CollectionId },
          success: Schema.Void,
        })
      )
      .prefix("/api/collections")
  )
  .add(
    /**
     * Every **Label**, for a personal browser. Another one is refused before
     * anybody looks whether the name exists.
     */
    HttpApiGroup.make("labels")
      .add(
        HttpApiEndpoint.post("rename", "/rename", {
          error: [...Refused, Unapproved, LabelGone, LabelTaken],
          payload: LabelRename,
          success: Schema.Void,
        })
      )
      .add(
        /** Its **Notes** stay. Repeating it changes nothing. */
        HttpApiEndpoint.post("remove", "/remove", {
          error: [...Refused, Unapproved],
          payload: Schema.Struct({ name: LabelName }),
          success: Schema.Void,
        })
      )
      .prefix("/api/labels")
  )
  .add(
    HttpApiGroup.make("browser")
      .add(
        HttpApiEndpoint.get("current", "/", {
          error: Refused,
          success: CurrentBrowser,
        })
      )
      .add(
        /**
         * Makes this one of the owner's personal browsers, because Google
         * vouched for the person. Repeating it changes nothing.
         */
        HttpApiEndpoint.post("enter", "/entry", {
          error: [...Refused, Unapproved],
          success: CurrentBrowser,
        })
      )
      .prefix("/api/browser")
  )
  .add(
    HttpApiGroup.make("account")
      .add(
        /**
         * Deletes the account with everything in it, and ends the access of
         * every browser. Only for a personal one. Once it answers, nobody
         * reaches the notes, and a failure after that does not undo it. Without
         * an answer, `GET /api/browser` says whether it happened.
         */
        HttpApiEndpoint.delete("delete", "/", {
          error: [...Refused, Unapproved],
          success: Schema.Void,
        })
      )
      .prefix("/api/account")
  )
  .add(
    HttpApiGroup.make("export")
      .add(
        /**
         * Everything the owner has, to take along. What is in **Trash** only
         * comes if asked for. Only for a personal browser.
         */
        HttpApiEndpoint.get("all", "/", {
          error: [...Refused, Unapproved],
          query: { trash: Schema.optionalKey(Schema.Literal("true")) },
          success: OwnerExport,
        })
      )
      .prefix("/api/export")
  )
  .add(
    /** The owner's browsers. Only a personal one may use these. */
    HttpApiGroup.make("browsers")
      .add(
        HttpApiEndpoint.get("list", "/", {
          error: [...Refused, Unapproved],
          success: Schema.Array(ApprovedBrowser),
        })
      )
      .add(
        /** Ends the access of another browser. Ending this one is signing out. */
        HttpApiEndpoint.delete("end", "/:id", {
          error: [...Refused, Unapproved],
          params: { id: Schema.String },
          success: Schema.Void,
        })
      )
      .add(
        /** Ends the access of every other browser. */
        HttpApiEndpoint.post("endOthers", "/end-others", {
          error: [...Refused, Unapproved],
          success: Schema.Void,
        })
      )
      .add(
        /** This browser was told of everyone who arrived until then. */
        HttpApiEndpoint.post("seeArrivals", "/arrivals/seen", {
          error: [...Refused, Unapproved],
          payload: Schema.Struct({ until: Schema.Number }),
          success: Schema.Void,
        })
      )
      .add(
        /** What a scanned QR code asks for. */
        HttpApiEndpoint.get("request", "/requests/:id", {
          error: [...Refused, Unapproved, RequestGone],
          params: { id: WorkRequestId },
          success: WorkRequest,
        })
      )
      .add(
        /** The same request, by the code that the work computer shows. */
        HttpApiEndpoint.post("findRequest", "/requests/find", {
          error: [...Refused, Unapproved, RequestGone],
          payload: Schema.Struct({ code: WorkCode }),
          success: WorkRequest,
        })
      )
      .add(
        HttpApiEndpoint.post("approve", "/requests/:id/approval", {
          error: [...Refused, Unapproved, RequestGone, AccessNotAllowed],
          params: { id: WorkRequestId },
          payload: WorkAccess,
          success: Schema.Void,
        })
      )
      .add(
        HttpApiEndpoint.post("refuse", "/requests/:id/refusal", {
          error: [...Refused, Unapproved, RequestGone],
          params: { id: WorkRequestId },
          success: Schema.Void,
        })
      )
      .prefix("/api/browsers")
  );
