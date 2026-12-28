import { Context, Effect, Layer } from "effect";
import type { IDBPDatabase } from "idb";
import { ThisBrowser } from "#this-browser";
import type { ActiveCopy } from "./active-copy.ts";
import { makeActiveKeeper, readActive } from "./active-copy.ts";
import type { LastPlace } from "./last-place.ts";
import type { NoteDatabase } from "./note-database.ts";
import { isErased, openDatabase } from "./note-database.ts";
import type { NoteRecord } from "./note-record.ts";

/** Text on the device is never older than this, plus the time to write it. */
const THROTTLE_MILLIS = 300;
/** What a window that closed left behind. */
export interface Leftovers {
  readonly place: LastPlace | undefined;
  readonly records: readonly NoteRecord[];
}

/** What the device had when this window opened. */
interface Opened extends Leftovers {
  /** The active **Notes** as last heard of, if there is a copy to show. */
  readonly active: ActiveCopy | undefined;
}

/**
 * What this browser keeps on the device between openings: text the server has
 * not confirmed, the **Note** that was open and a copy of the active ones. Only a personal browser keeps
 * anything, and each owner only ever gets their own back.
 */
export class NoteStore extends Context.Service<
  NoteStore,
  {
    /** Whether the last attempt to write failed. The text is then only here. */
    readonly failed: () => boolean;
    /** Writes now. Resolves when it is on the device or has failed. */
    readonly flush: () => Promise<void>;
    /** Hides the copy of the active **Notes** until it is kept again. */
    readonly hideActive: () => void;
    /** Keeps a record as it is now, or stops keeping it. */
    readonly keep: (id: string, record: NoteRecord | undefined) => void;
    /** Keeps the active **Notes**, as `current` says once it is time. */
    readonly keepActive: (current: () => ActiveCopy) => void;
    readonly keepPlace: (place: LastPlace) => void;
    readonly opened: Opened;
    /** Hears about failures, recoveries and other windows' leftovers. */
    readonly watch: (watcher: StoreWatcher) => void;
  }
>()("pingo/NoteStore") {
  static readonly layer = Layer.effect(
    NoteStore,
    Effect.gen(function* () {
      const { owner, personal } = yield* ThisBrowser;
      return personal
        ? yield* Effect.promise(() => openStore(owner))
        : keepsNothing;
    })
  );
}

export interface StoreWatcher {
  readonly found: (leftovers: Leftovers) => void;
  readonly settled: () => void;
}

const nothing: Leftovers = { place: undefined, records: [] };

const keepsNothing = NoteStore.of({
  failed: () => false,
  flush: () => Promise.resolve(),
  hideActive: () => undefined,
  keep: () => undefined,
  keepActive: () => undefined,
  keepPlace: () => undefined,
  opened: { ...nothing, active: undefined },
  watch: () => undefined,
});

const lockOf = (page: string) => `pingo-page-${page}`;

/** Runs alone among the open windows. An old browser without locks just runs. */
const alone = <A>(work: () => Promise<A>): Promise<A> =>
  "locks" in navigator ? navigator.locks.request("pingo-claim", work) : work();

/** The open windows of this browser, told apart by the lock each one holds. */
const openPages = async () => {
  if (!("locks" in navigator)) {
    return new Set<string | undefined>();
  }
  const { held = [] } = await navigator.locks.query();
  return new Set(held.map(({ name }) => name));
};

/**
 * Takes over what closed windows left. Two open windows never answer for the
 * same record, or both would send it as different writes. The rows stay as they
 * are until this window kept their text in its own, see `takenOver`.
 */
const claim = async (
  database: IDBPDatabase<NoteDatabase>,
  owner: string,
  page: string
) => {
  const others = await openPages();
  const change = database.transaction(["notes", "places"], "readwrite");
  const notes = change.objectStore("notes");
  const places = change.objectStore("places");
  const busy = new Set<string>();
  const isFree = (row: { readonly page: string }) => {
    if (row.page === page) {
      return false;
    }
    const left = !others.has(lockOf(row.page));
    if (!left) {
      busy.add(row.page);
    }
    return left;
  };
  const [kept, where] = await Promise.all([
    notes.index("owner").getAll(owner),
    places.get(owner),
  ]);
  // Of two texts for one note, the window that a person left last goes first:
  // its text stays in that note, where they come back to.
  const isLast = (row: { readonly page: string }) => row.page === where?.page;
  const free = kept
    .filter(isFree)
    .sort((a, b) => Number(isLast(b)) - Number(isLast(a)));
  const place = where && isFree(where) ? where.place : undefined;
  await Promise.all([
    ...free.map((row) => notes.put({ ...row, page })),
    change.done,
  ]);
  return {
    busy,
    leftovers: { place, records: free.map(({ record }) => record) },
    rows: free.map(({ id }) => id),
  };
};

const openStore = async (owner: string): Promise<typeof NoteStore.Service> => {
  // At the same time as the rest, so that nothing waits for it alone.
  const reading = readActive(owner);
  const page = crypto.randomUUID();
  const watchers = new Set<StoreWatcher>();
  /** What the next write changes. `undefined` removes the record. */
  let waiting = new Map<string, NoteRecord | undefined>();
  let waitingPlace: LastPlace | undefined;
  /** The last thing said about each record, on its way or not. */
  const latest = new Map<string, NoteRecord | undefined>();
  let latestPlace: LastPlace | undefined;
  /** What may be on the device, so only that is ever removed. */
  const stored = new Set<string>();
  /**
   * A row of this window alone. Another one can have the same note open, and
   * writing or removing its row could erase the only copy of a text.
   */
  const rowOf = (id: string) => `${id} ${page}`;
  /**
   * Rows of closed windows. They go in the same change that keeps here what
   * they had, so there is no moment without either.
   */
  const takenOver = new Set<string>();
  /** Only once their text waits to be kept here, or a write could be early. */
  const replace = (rows: readonly string[]) => {
    for (const row of rows) {
      takenOver.add(row);
    }
  };
  let failed = false;
  let askedToPersist = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing: Promise<unknown> = Promise.resolve();
  let connection: Promise<IDBPDatabase<NoteDatabase>> | undefined;

  const connect = () => {
    connection ??= openDatabase(() => {
      connection = undefined;
    });
    return connection;
  };

  const settled = (failure: boolean) => {
    const changed = failed !== failure;
    failed = failure;
    if (failure) {
      connection = undefined;
    } else if (!askedToPersist) {
      // Asks the browser not to clear this when space runs out. It may refuse.
      askedToPersist = true;
      navigator.storage?.persist?.().catch(() => undefined);
    }
    if (changed) {
      for (const { settled: tell } of watchers) {
        tell();
      }
    }
  };

  const write = async () => {
    const records = waiting;
    const place = waitingPlace;
    if (records.size === 0 && !place) {
      return;
    }
    const replaced = [...takenOver];
    takenOver.clear();
    waiting = new Map();
    waitingPlace = undefined;
    try {
      const database = await connect();
      if (isErased()) {
        return;
      }
      const change = database.transaction(["notes", "places"], "readwrite", {
        durability: "strict",
      });
      const notes = change.objectStore("notes");
      const work: Promise<unknown>[] = [];
      const gone = [...replaced];
      for (const [id, record] of records) {
        if (record) {
          stored.add(id);
          work.push(notes.put({ id: rowOf(id), owner, page, record }));
        } else {
          gone.push(rowOf(id));
        }
      }
      work.push(...gone.map((row) => notes.delete([owner, row])));
      if (place) {
        work.push(change.objectStore("places").put({ owner, page, place }));
      }
      // A page that is going away never hears that its requests are done, and
      // its browser drops a change that nobody asked to finish.
      change.commit();
      await Promise.all([...work, change.done]);
      settled(false);
    } catch {
      // A later write may already hold newer text. Only the newest goes back.
      for (const [id, record] of records) {
        if (latest.get(id) === record) {
          waiting.set(id, record);
        }
      }
      if (place === latestPlace) {
        waitingPlace = place;
      }
      replace(replaced);
      settled(true);
    }
  };

  // Never behind a write in progress, because this may be the last chance. The
  // device applies the changes in the order they start.
  const flush = async () => {
    clearTimeout(timer);
    timer = undefined;
    writing = Promise.all([writing, write()]);
    await writing;
  };

  // Not a pause after the last key: dictation may not pause for minutes.
  const schedule = () => {
    timer ??= setTimeout(flush, THROTTLE_MILLIS);
  };

  const take = async () => {
    const database = await connect();
    const { busy, leftovers, rows } = await alone(() =>
      claim(database, owner, page)
    );
    for (const { id } of leftovers.records) {
      stored.add(id);
    }
    return { busy, leftovers, rows };
  };

  let opened = nothing;
  if ("locks" in navigator) {
    // Held until this window is gone, however it goes.
    await new Promise<void>((resolve) => {
      navigator.locks.request(lockOf(page), () => {
        resolve();
        return new Promise(() => undefined);
      });
    });
  }
  /** Waits for another window to close, then takes what it left. */
  const inherit = async (from: string) => {
    // Granted when that window is gone, and given back so it counts as closed.
    await navigator.locks.request(lockOf(from), () => undefined);
    const { leftovers, rows } = await take();
    for (const { found } of watchers) {
      found(leftovers);
    }
    replace(rows);
  };
  try {
    const { busy, leftovers, rows } = await take();
    opened = leftovers;
    replace(rows);
    for (const other of busy) {
      inherit(other).catch(() => undefined);
    }
  } catch {
    failed = true;
    connection = undefined;
  }

  const active = await reading;
  const keeper = makeActiveKeeper(owner, active);

  return NoteStore.of({
    failed: () => failed,
    flush: () => {
      keeper.flush();
      return flush();
    },
    hideActive: keeper.hide,
    keepActive: keeper.keep,
    keep: (id, record) => {
      if (record || stored.has(id) || waiting.has(id)) {
        latest.set(id, record);
        waiting.set(id, record);
        schedule();
      }
    },
    keepPlace: (place) => {
      latestPlace = place;
      waitingPlace = place;
      schedule();
    },
    opened: { ...opened, active },
    watch: (watcher) => watchers.add(watcher),
  });
};
