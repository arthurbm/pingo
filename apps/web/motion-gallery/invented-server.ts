import type {
  Arrival,
  Collection,
  LifecycleState,
  Note,
  NoteWrite,
  PingoApi,
  PinPlace,
} from "@pingo/domain";
import {
  isTrashed,
  lifecycleOf,
  placePin,
  TRASH_MILLIS,
  WriteRefused,
} from "@pingo/domain";
import { Context, Effect, Layer, Queue, Stream, SubscriptionRef } from "effect";
import type { HttpApiClient } from "effect/http-api";
import type { NoteEvent } from "../src/server.ts";

export type { NoteEvent } from "../src/server.ts";

/** What the address asks for: `empty`, or how many notes there are. */
const asked = new URLSearchParams(location.search);
const isWork = asked.has("work");
const WORK = "00000000-0000-4000-8000-0000000000c1";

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
    id: WORK,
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
    collection: isWork ? WORK : null,
    editedAt,
    id: crypto.randomUUID(),
    revision: 1,
    title,
  };
  notes.set(note.id, note);
  return note;
};
// Enough to scroll.
const count = asked.has("empty") ? 0 : Number(asked.get("notes") ?? "24");
for (let index = 0; index < count; index += 1) {
  const [title, body] = texts[index % texts.length] ?? texts[0];
  // Of many lengths, as real ones are.
  const long = index % 5 === 3 ? ` ${body}`.repeat((index % 4) + 2) : "";
  add(title, body + long, Date.now() - (index + 1) * 3 * HOUR);
}
let pins: readonly string[] = [...notes.keys()].slice(
  6,
  6 + Number(asked.get("pins") ?? "0")
);

type Network = "conflicting" | "off" | "on" | "refusing" | "slow";
let network: Network = "on";
let cut: (() => void) | undefined;
const listeners = new Set<(event: NoteEvent) => void>();
const arrivals = Effect.runSync(SubscriptionRef.make<readonly Arrival[]>([]));
const setArrivals = (next: readonly Arrival[]) =>
  Effect.runSync(SubscriptionRef.set(arrivals, next));

const offline = Effect.fail("offline" as const);
const answer = <A>(value: () => A) =>
  Effect.suspend(() => (network === "off" ? offline : Effect.sync(value))).pipe(
    Effect.delay(network === "slow" ? "5 seconds" : "120 millis")
  );

const write = Effect.fnUntraced(function* ({
  params: { id },
  payload,
}: {
  readonly params: { readonly id: string };
  readonly payload: NoteWrite;
}) {
  const current = notes.get(id);
  if (network === "conflicting" && current) {
    network = "on";
    const mine = add(payload.title, payload.body, Date.now());
    return yield* new WriteRefused({
      reason: { _tag: "Stale", copy: mine, current },
    });
  }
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

const tell = (event: NoteEvent) => {
  for (const hear of listeners) {
    hear(event);
  }
};
const setPins = (next: readonly string[]) => {
  pins = next;
  tell({ _tag: "CollectionsChanged", collections, pins: pinNews() });
};
let revision = 0;
const pinNews = () => {
  revision += 1;
  return { notes: [...pins], revision };
};

/** Moves a note to the archive, **Trash** or back. */
const move = (id: string, state: LifecycleState) => {
  const { archived: _, eraseAt: __, ...saved } = notes.get(id) as Note;
  const note: Note = {
    ...saved,
    revision: saved.revision + 1,
    ...(state === "archived" ? { archived: true } : {}),
    ...(state === "trashed" ? { eraseAt: Date.now() + TRASH_MILLIS } : {}),
  };
  notes.set(id, note);
  pins = pins.filter((other) => other !== id);
  return note;
};

const inState = (state: LifecycleState) =>
  [...notes.values()].filter((note) => lifecycleOf(note) === state);

const answerArrival = () => answer(() => setArrivals([]));

export class Server extends Context.Service<
  Server,
  {
    readonly arrivals: Stream.Stream<readonly Arrival[]>;
    readonly api: HttpApiClient.ForApi<typeof PingoApi>;
    readonly live: (on: {
      readonly connecting: Effect.Effect<void>;
      readonly lost: Effect.Effect<void>;
    }) => Stream.Stream<NoteEvent>;
  }
>()("pingo/Server") {
  static readonly layer = Layer.succeed(Server, {
    arrivals: SubscriptionRef.changes(arrivals),
    api: {
      browsers: {
        end: answerArrival,
        list: () => answer(() => []),
        seeArrivals: answerArrival,
        approve: () => answer(() => undefined),
        refuse: () => answer(() => undefined),
        request: ({ params: { id } }: { readonly params: { id: string } }) =>
          answer(() => ({
            browser: { name: "Chrome", system: "Windows" },
            expiresAt: Date.now() + 10 * MINUTE,
            id,
            number: "47",
          })),
      },
      collections: { create: () => answer(() => undefined) },
      notes: {
        changeState: ({
          params: { id },
          payload: { state },
        }: {
          readonly params: { readonly id: string };
          readonly payload: { readonly state: LifecycleState };
        }) => answer(() => move(id, state)),
        erase: ({
          payload,
        }: {
          readonly payload: { readonly notes: readonly { id: string }[] };
        }) =>
          answer(() => {
            for (const { id } of payload.notes) {
              notes.delete(id);
            }
          }),
        label: ({ params: { id } }: { readonly params: { id: string } }) =>
          answer(() => notes.get(id)),
        pin: ({
          params: { id },
          payload,
        }: {
          readonly params: { readonly id: string };
          readonly payload: PinPlace;
        }) =>
          answer(() => {
            setPins(placePin(pins, id, payload));
            return { notes: [...pins], revision };
          }),
        unpin: ({ params: { id } }: { readonly params: { id: string } }) =>
          answer(() => {
            setPins(pins.filter((other) => other !== id));
            return { notes: [...pins], revision };
          }),
        write,
      },
    } as never,
    live: ({ connecting, lost }) => {
      const connection = Stream.callback<NoteEvent>((queue) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            const hear = (event: NoteEvent) => Queue.offerUnsafe(queue, event);
            hear({
              _tag: "Snapshot",
              arrivals: [],
              collections,
              archive: inState("archived"),
              notes: inState("active"),
              pins: pinNews(),
              ...(isWork ? {} : { labels: [], trash: inState("trashed") }),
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
  });
}

/** What a phone says of the QR code on this work computer. */
let answered: "Approved" | "Expired" | "Refused" | "Waiting" = "Waiting";
let requests = 0;
/** The one part of the server that `src/server.ts` does not reach. */
const reach = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  if (!url.includes("/api/work/request")) {
    return reach(input, init);
  }
  const method = input instanceof Request ? input.method : init?.method;
  if (method === "POST") {
    requests += 1;
    answered = "Waiting";
  }
  const waits = {
    code: `4839201${requests % 10}`,
    expiresAt: Date.now() + 10 * MINUTE,
    id: `invented-request-0000${requests % 10}`,
    number: "47",
  };
  return Promise.resolve(
    Response.json({ _tag: answered, ...(answered === "Waiting" ? waits : {}) })
  );
};

/** What happens outside the phone. */
export const world = {
  /** Somebody decides about the QR code, or nobody does in time. */
  answer: (next: typeof answered) => {
    answered = next;
  },
  /** Another device writes a note. */
  arrive: () => {
    const [title, body] = texts[notes.size % texts.length] ?? texts[0];
    const note = add(title, body, Date.now());
    tell({ _tag: "NoteWritten", note });
    return note.id;
  },
  /** It leaves what this browser may see. */
  lose: (id: string) => {
    notes.delete(id);
    tell({ _tag: "NoteRemoved", id });
  },
  /** Every note, the newest first, as the grid shows them. */
  notes: () =>
    [...notes.values()]
      .filter((note) => !(isTrashed(note) || note.archived))
      .sort((a, b) => b.editedAt - a.editedAt)
      .map(({ id }) => id),
  /** Puts these in **Trash** without anybody looking. */
  throwAway: (ids: readonly string[]) => {
    for (const id of ids) {
      tell({ _tag: "NoteRemoved", id, trashed: move(id, "trashed") });
    }
  },
  /** The person signs in on another device. */
  signIn: () =>
    setArrivals([
      {
        arrivedAt: Date.now() - MINUTE,
        browser: { name: "Firefox", system: "Windows" },
        id: crypto.randomUUID(),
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
