import { createServer } from "@emulators/core";
import {
  getGoogleStore,
  googlePlugin,
  seedFromConfig,
} from "@emulators/google";

/** The OAuth client the emulator accepts. Fake on purpose. */
export const EMULATED_CLIENT = {
  id: "emulated-client-id",
  secret: "emulated-client-secret",
};

/** Someone with a Google account. */
export interface EmulatedPerson {
  readonly email: string;
  readonly emailVerified?: boolean;
  /** Google's stable identifier. The same address can change hands. */
  readonly subject: string;
  /** The Workspace that manages the address. None for an outside address. */
  readonly workspace?: string | null;
}

/** Adds or replaces a person: `POST` one as JSON. For tests. */
export const PEOPLE_PATH = "/emulated-google/people";

/** Everything the emulator answers. The rest belongs to the app. */
const PATHS = ["/o/oauth2/", "/oauth2/", PEOPLE_PATH];

/**
 * Google sign-in without Google, for local development and tests. It runs in
 * Node, outside the Worker, so no deployable bundle can contain it.
 */
export const emulatedGoogle = (options: {
  /** Where the browser and the Worker reach it. */
  readonly baseUrl: string;
  readonly people?: readonly EmulatedPerson[];
  readonly redirectUri: string;
}) => {
  const { app, store } = createServer(googlePlugin, {
    baseUrl: options.baseUrl,
  });
  googlePlugin.seed?.(store, options.baseUrl);
  const { users } = getGoogleStore(store);
  for (const user of users.all()) {
    users.delete(user.id);
  }
  seedFromConfig(store, options.baseUrl, {
    oauth_clients: [
      {
        client_id: EMULATED_CLIENT.id,
        client_secret: EMULATED_CLIENT.secret,
        name: "Pingo",
        redirect_uris: [options.redirectUri],
      },
    ],
  });

  const add = (person: EmulatedPerson) => {
    const previous = users.findOneBy("email", person.email);
    if (previous) {
      users.delete(previous.id);
    }
    users.insert({
      email: person.email,
      email_verified: person.emailVerified ?? true,
      family_name: "",
      given_name: "",
      hd:
        person.workspace === undefined
          ? (person.email.split("@")[1] ?? null)
          : person.workspace,
      locale: "pt-BR",
      name: person.email.split("@")[0] ?? "",
      picture: null,
      uid: person.subject,
    });
  };
  for (const person of options.people ?? []) {
    add(person);
  }

  /** Answers what Google would, or `undefined` for a path that is not its own. */
  return async (request: Request): Promise<Response | undefined> => {
    const { pathname } = new URL(request.url);
    if (!PATHS.some((path) => pathname.startsWith(path))) {
      return;
    }
    if (pathname === PEOPLE_PATH) {
      add((await request.json()) as EmulatedPerson);
      return new Response(null, { status: 204 });
    }
    return app.fetch(request);
  };
};
