import { LoginApi } from "@pingo/domain";
import { Effect } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";

/**
 * Which account is signed in, so nobody activates the wrong one. `null` when
 * the server does not say in time. The screen works without it.
 */
export const findEmail = HttpApiClient.make(LoginApi, {
  baseUrl: location.origin,
}).pipe(
  Effect.flatMap(({ login }) => login.current()),
  Effect.map((person) => person?.email ?? null),
  Effect.timeout("5 seconds"),
  Effect.orElseSucceed(() => null),
  Effect.provide(FetchHttpClient.layer)
);
