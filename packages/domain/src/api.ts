import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

/** How many times the owner has pinged Pingo. A placeholder for **Notes**. */
export const Pings = Schema.Struct({ count: Schema.Int });
export type Pings = typeof Pings.Type;

/** The request carries no identity this deployment accepts. */
export class Unauthenticated extends Schema.TaggedError<Unauthenticated>()(
  "Unauthenticated",
  {},
  { httpApiStatus: 401 }
) {}

/** The HTTP contract. The web app derives its client from it. */
export const PingoApi = HttpApi.make("pingo").add(
  HttpApiGroup.make("pings")
    .add(
      HttpApiEndpoint.get("read", "/pings", {
        error: Unauthenticated,
        success: Pings,
      }),
      HttpApiEndpoint.post("record", "/pings", {
        error: Unauthenticated,
        success: Pings,
      })
    )
    .prefix("/api")
);
