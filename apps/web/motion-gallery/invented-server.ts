import type {
  AccessRequest,
  Collection,
  Note,
  NoteWrite,
  PingoApi,
} from "@pingo/domain";
import { WriteRefused } from "@pingo/domain";
import { Context, Effect, Layer, Queue, Stream, SubscriptionRef } from "effect";
import type { HttpApiClient } from "effect/http-api";
import type { NoteEvent } from "../src/server.ts";

export type { NoteEvent } from "../src/server.ts";

/**
 * A server with one owner that only exists in this page, in place of
 * `src/server.ts`. The moments of the gallery move it with `world`.
 */
const HOUR = 3_600_000;
const MINUTE = 60_000;

const collections: Collection[] = [
  {
    color: "blue",
    icon: "briefcase",
    id: "00000000-0000-4000-8000-0000000000c1",
    name: "Trabalho",
    sharedUntil: Date.now() + 1000 * HOUR,
  },
];

const texts = [
  ["", "Queria um mapa que soubesse quando eu tenho meia hora sobrando."],
  ["Compras", "Café moído, pão de queijo, pilha pequena."],
  ["", "Perguntar à Bia como ela descobre as lojinhas de uma cidade nova."],
  ["Título da palestra", "O que cabe entre uma ideia e um caderno"],
  ["", "Trocar a resistência do chuveiro antes do frio chegar de vez."],
  ["Livro", "Capítulo três, a parte da estação de trem."],
] as const;

const notes = new Map<string, Note>();
const add = (title: string, body: string, editedAt: number) => {
  const note: Note = {
    body,
    collection: null,
    editedAt,
    id: crypto.randomUUID(),
    revision: 1,
    title,
  };
  notes.set(note.id, note);
  return note;
};
// Enough to scroll.
for (let round = 0; round < 4; round += 1) {
  for (const [index, [title, body]] of texts.entries()) {
    add(title, body, Date.now() - (round * 24 + index + 1) * HOUR);
  }
}

type Network = "off" | "on" | "refusing" | "slow";
let network: Network = "on";
let cut: (() => void) | undefined;
const listeners = new Set<(event: NoteEvent) => void>();
const requests = Effect.runSync(
  SubscriptionRef.make<readonly AccessRequest[]>([])
);
const setRequests = (next: readonly AccessRequest[]) =>
  Effect.runSync(SubscriptionRef.set(requests, next));

const offline = Effect.fail("offline" as const);
const answer = <A>(value: () => A) =>
  Effect.suspend(() => (network === "off" ? offline : Effect.sync(value))).pipe(
    Effect.delay(network === "slow" ? "5 seconds" : "120 millis")
  );

const write = ({
  params: { id },
  payload,
}: {
  readonly params: { readonly id: string };
  readonly payload: NoteWrite;
}) =>
  Effect.gen(function* () {
    const current = notes.get(id);
    if (network === "refusing" && current) {
      return yield* new WriteRefused({ reason: { _tag: "Stale", current } });
    }
    return yield* answer(() => {
      const note: Note = {
        body: payload.body,
        collection:
          payload.collection === undefined
            ? (current?.collection ?? null)
            : payload.collection,
        editedAt: Date.now(),
        id,
        revision: payload.baseRevision + 1,
        title: payload.title,
      };
      notes.set(id, note);
      return note;
    });
  });

const decide = ({ params }: { readonly params: { readonly id: string } }) =>
  answer(() => {
    setRequests([]);
    return params.id;
  });

export class Server extends Context.Service<
  Server,
  {
    readonly api: HttpApiClient.ForApi<typeof PingoApi>;
    readonly live: (on: {
      readonly connecting: Effect.Effect<void>;
      readonly lost: Effect.Effect<void>;
    }) => Stream.Stream<NoteEvent>;
    readonly requests: Stream.Stream<readonly AccessRequest[]>;
  }
>()("pingo/Server") {
  static readonly layer = Layer.succeed(Server, {
    api: {
      browsers: {
        approve: decide,
        list: () => answer(() => []),
        refuse: decide,
      },
      collections: { create: () => answer(() => undefined) },
      notes: { write },
    } as never,
    live: ({ connecting, lost }) => {
      const connection = Stream.callback<NoteEvent>((queue) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            const hear = (event: NoteEvent) => Queue.offerUnsafe(queue, event);
            hear({
              _tag: "Snapshot",
              collections,
              notes: [...notes.values()],
              requests: [],
            });
            listeners.add(hear);
            cut = () => Queue.endUnsafe(queue);
            return hear;
          }),
          (hear) => Effect.sync(() => listeners.delete(hear))
        )
      );
      const once: Stream.Stream<NoteEvent> = Stream.fromEffectDrain(
        connecting
      ).pipe(
        Stream.concat(
          Stream.suspend(() => (network === "off" ? Stream.empty : connection))
        ),
        Stream.concat(Stream.fromEffectDrain(lost)),
        Stream.concat(Stream.fromEffectDrain(Effect.sleep("700 millis")))
      );
      return Stream.forever(once);
    },
    requests: SubscriptionRef.changes(requests),
  });
}

/** What happens outside the phone. */
export const world = {
  /** Another device writes a note. */
  arrive: () => {
    const [title, body] = texts[notes.size % texts.length] ?? texts[0];
    const note = add(title, body, Date.now());
    for (const hear of listeners) {
      hear({ _tag: "NoteWritten", note });
    }
  },
  /** Another browser asks for access. */
  ask: () =>
    setRequests([
      {
        browser: { name: "Firefox", system: "Windows" },
        id: crypto.randomUUID(),
        number: "42",
        requestedAt: Date.now() - MINUTE,
        restricted: false,
      },
    ]),
  turn: (next: Network) => {
    network = next;
    if (next === "off") {
      cut?.();
    }
  },
};
export type World = typeof world;
