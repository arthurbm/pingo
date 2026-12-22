import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import {
  AccessChoice,
  AccessNotAllowed,
  AlreadyActivated,
  ApprovedBrowser,
  BrowserStatus,
  CurrentBrowser,
  RecoveryCode,
  RecoveryCodeRefused,
  RecoveryCodeReplaced,
  RequestGone,
  TooManyAttempts,
  Unapproved,
  Unauthenticated,
} from "./browser.ts";
import { CollectionId, NewCollection } from "./collections.ts";
import { NoteId, NoteReceipt, NoteWrite, WriteRefused } from "./notes.ts";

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
         * Trusts the owner's first browser. Until the code is confirmed as
         * stored, the same browser may ask again and gets another one.
         */
        HttpApiEndpoint.post("activate", "/activation", {
          error: [Unauthenticated, Unapproved, AlreadyActivated],
          success: RecoveryCode,
        })
      )
      .add(
        HttpApiEndpoint.post("confirmRecoveryCode", "/recovery-code/stored", {
          error: [Unauthenticated, Unapproved, RecoveryCodeReplaced],
          payload: RecoveryCode,
          success: Schema.Void,
        })
      )
      .add(
        /**
         * Asks the trusted browsers for access and answers where this one then
         * stands. Repeating it keeps the request that is waiting.
         */
        HttpApiEndpoint.post("ask", "/request", {
          error: Unauthenticated,
          success: BrowserStatus,
        })
      )
      .add(
        /**
         * Trusts this browser, ends the access of all others and answers with
         * the next code. The one that was used stops working.
         */
        HttpApiEndpoint.post("recover", "/recovery", {
          error: [
            Unauthenticated,
            Unapproved,
            RecoveryCodeRefused,
            TooManyAttempts,
          ],
          payload: RecoveryCode,
          success: RecoveryCode,
        })
      )
      .prefix("/api/browser")
  )
  .add(
    /** The owner's browsers. Only a trusted one may use these. */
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
        /** Ends the access of every other browser and refuses who is waiting. */
        HttpApiEndpoint.post("endOthers", "/end-others", {
          error: [Unauthenticated, Unapproved],
          success: Schema.Void,
        })
      )
      .add(
        HttpApiEndpoint.post("approve", "/requests/:id/approval", {
          error: [Unauthenticated, Unapproved, RequestGone, AccessNotAllowed],
          params: { id: Schema.String },
          payload: Schema.Struct({ access: AccessChoice }),
          success: Schema.Void,
        })
      )
      .add(
        HttpApiEndpoint.post("refuse", "/requests/:id/refusal", {
          error: [Unauthenticated, Unapproved, RequestGone],
          params: { id: Schema.String },
          success: Schema.Void,
        })
      )
      .prefix("/api/browsers")
  );
