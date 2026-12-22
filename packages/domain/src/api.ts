import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import {
  AlreadyActivated,
  CurrentBrowser,
  RecoveryCode,
  RecoveryCodeReplaced,
  Unapproved,
  Unauthenticated,
} from "./browser.ts";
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
          error: [Unauthenticated, AlreadyActivated],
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
      .prefix("/api/browser")
  );
