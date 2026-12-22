import type { Gesture } from "./gestures.ts";
import { timingOf } from "./gestures.ts";

/**
 * Decides which Pingo moves. A page can show several, and only one has the
 * turn. Whoever wants him to do something says so here, by the name of the
 * place and of the gesture, and never moves a face directly.
 *
 * The turn goes to the place in front, then to news in any other, then to a
 * flight, then to idling. Everyone else holds a still pose. Typing takes the
 * turn from all of them, except for the one line he writes when text starts.
 */

/** Alone for this long, he falls asleep. */
const AWAKE_MILLIS = 22_000;
/** Without a key for this long, the person is not typing. */
const QUIET_MILLIS = 1000;
/** Holding the same thing again this soon is not news. */
const SAME_NEWS_MILLIS = 1000;

export interface Performance {
  /** Seconds into the gesture where this begins, or where it stays. */
  readonly from: number;
  readonly gesture: Gesture;
  /** Whether it has the turn. Otherwise it is a still pose. */
  readonly moving: boolean;
  /** A new number each time something starts. */
  readonly turn: number;
}

/** What one face on the page says about itself. */
export interface FaceWants {
  /** Whether a sheet is over it. */
  readonly covered: () => boolean;
  /** Shown once and then held, for as long as it is so. */
  readonly holds: Gesture | null;
  /** `spare` idles only while no other place does. */
  readonly idles: "first" | "never" | "spare";
  readonly onScreen: boolean;
  /** Takes the pose of what it holds at once, without acting it out. */
  readonly quietly?: boolean;
}

interface Act {
  began: number | undefined;
  readonly gesture: Gesture;
  /** It ended or was cut short, and only its last pose remains. */
  over: boolean;
}

interface Part {
  readonly faces: Set<{ wants: FaceWants }>;
  held: Act | undefined;
  idle: Act | undefined;
  lastHeld: { readonly at: number; readonly gesture: Gesture } | undefined;
  once: Act | undefined;
  shown: Performance;
  readonly watchers: Set<(performance: Performance) => void>;
  writing: Act | undefined;
}

const RANK = { flight: 2, front: 4, idle: 1, news: 3, spare: 0 };

const act = (gesture: Gesture, over = false): Act => ({
  began: undefined,
  gesture,
  over,
});

const endOf = ({ began, gesture }: Act) => {
  const { starts = 0, still } = timingOf(gesture);
  return (began ?? 0) + (still - starts) * 1000;
};

const isSeen = ({ faces }: Part) =>
  Array.from(faces).some(({ wants }) => wants.onScreen && !wants.covered());

/** The pose of a place that does not have the turn. */
const poseOf = ({ held, idle, writing }: Part): Gesture => {
  if (held && (held.over || held.began !== undefined)) {
    return held.gesture;
  }
  if (writing) {
    return writing.gesture;
  }
  return idle?.over ? idle.gesture : "rest";
};

export const makeStage = ({
  front,
  isCalm,
  isHidden,
  writer,
}: {
  /** The place that goes before every other, such as a toast. */
  readonly front?: string | undefined;
  /** Whether the person prefers reduced motion. */
  readonly isCalm: () => boolean;
  /** Whether nobody can see the window. */
  readonly isHidden: () => boolean;
  /** The place where he writes while the person does. */
  readonly writer?: string | undefined;
}) => {
  const rankOf = (part: string, gesture: Gesture) => {
    if (part === front) {
      return RANK.front;
    }
    return gesture === "flight" ? RANK.flight : RANK.news;
  };
  const parts = new Map<string, Part>();
  let typedAt = Number.NEGATIVE_INFINITY;
  let touchedAt = Number.NEGATIVE_INFINITY;
  let turns = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const now = () => performance.now();
  const isQuiet = () => now() - typedAt >= QUIET_MILLIS;

  const partOf = (name: string): Part => {
    const known = parts.get(name);
    if (known) {
      return known;
    }
    const part: Part = {
      faces: new Set(),
      held: undefined,
      idle: undefined,
      lastHeld: undefined,
      once: undefined,
      shown: { from: 0, gesture: "rest", moving: false, turn: 0 },
      watchers: new Set(),
      writing: undefined,
    };
    parts.set(name, part);
    return part;
  };

  const show = (part: Part, next: Omit<Performance, "turn">, isNew = false) => {
    const { from, gesture, moving, turn } = part.shown;
    if (
      !isNew &&
      gesture === next.gesture &&
      moving === next.moving &&
      (moving || from === next.from)
    ) {
      return;
    }
    turns += isNew ? 1 : 0;
    part.shown = { ...next, turn: isNew ? turns : turn };
    for (const watcher of part.watchers) {
      watcher(part.shown);
    }
  };

  /** What a place would do with the turn, and how much it matters. */
  const wantOf = (
    name: string,
    part: Part
  ): { readonly doing: Act; readonly rank: number } | undefined => {
    const { held, once, writing } = part;
    if (once) {
      return { doing: once, rank: rankOf(name, once.gesture) };
    }
    if (held && !held.over && (held.began !== undefined || isQuiet())) {
      return { doing: held, rank: RANK.news };
    }
    if (writing && !writing.over) {
      return { doing: writing, rank: RANK.news };
    }
    const idles = Array.from(part.faces, ({ wants }) =>
      wants.onScreen ? wants.idles : "never"
    );
    if (held || writing || !isQuiet() || idles.every((i) => i === "never")) {
      part.idle = undefined;
      return;
    }
    part.idle ??= act("idle");
    return part.idle.over
      ? undefined
      : {
          doing: part.idle,
          rank: idles.includes("first") ? RANK.idle : RANK.spare,
        };
  };

  /** Ends what has reached its last pose. */
  const finish = (part: Part) => {
    const time = now();
    for (const doing of [part.held, part.writing, part.idle]) {
      if (doing?.began !== undefined && time >= endOf(doing)) {
        doing.over = true;
      }
    }
    if (part.once?.began !== undefined && time >= endOf(part.once)) {
      part.once = undefined;
    }
    const { idle } = part;
    if (
      idle?.gesture === "idle" &&
      idle.began !== undefined &&
      time - Math.max(idle.began, touchedAt) >= AWAKE_MILLIS
    ) {
      part.idle = act("nap");
    }
  };

  /** Without the turn, what had begun is over. Only a flight waits for its own. */
  const lose = (part: Part) => {
    for (const doing of [part.held, part.writing]) {
      if (doing?.began !== undefined) {
        doing.over = true;
      }
    }
    if (!part.idle?.over) {
      part.idle = undefined;
    }
    if (part.once?.began !== undefined || part.once?.gesture !== "flight") {
      part.once = undefined;
    }
  };

  /** Everyone holds a pose, and what was asked for is still a pose for a while. */
  const showCalm = (part: Part) => {
    part.idle = undefined;
    const { held, once, writing } = part;
    if (once) {
      once.began ??= now();
    }
    if (held) {
      held.over = true;
    }
    if (writing) {
      writing.over = true;
    }
    const gesture = once?.gesture ?? poseOf(part);
    show(part, { from: timingOf(gesture).calm, gesture, moving: false });
  };

  const winner = () => {
    let best: { doing: Act; part: Part; rank: number } | undefined;
    for (const [name, part] of parts) {
      const want = isSeen(part) ? wantOf(name, part) : undefined;
      const isNewer = want?.doing.began === undefined;
      if (
        want &&
        (!best || want.rank > best.rank || (want.rank === best.rank && isNewer))
      ) {
        best = { ...want, part };
      }
    }
    return best;
  };

  /** Milliseconds until something changes by itself. */
  const nextChange = (doing: Act | undefined) => {
    const time = now();
    const times = isQuiet() ? [] : [typedAt + QUIET_MILLIS];
    if (doing?.gesture === "idle") {
      times.push(Math.max(doing.began ?? time, touchedAt) + AWAKE_MILLIS);
    } else if (doing) {
      times.push(endOf(doing));
    }
    for (const { once } of isCalm() ? parts.values() : []) {
      if (once) {
        times.push(endOf(once));
      }
    }
    return times.length > 0 ? Math.min(...times) - time : undefined;
  };

  /** Whoever does not have the turn holds a pose. */
  const showStill = (part: Part) => {
    lose(part);
    const gesture = poseOf(part);
    show(part, { from: timingOf(gesture).still, gesture, moving: false });
  };

  const showMoving = (part: Part, doing: Act) => {
    const { gesture } = doing;
    const isNew = doing.began === undefined;
    doing.began ??= now();
    const from = timingOf(gesture).starts ?? 0;
    show(part, { from, gesture, moving: true }, isNew);
  };

  const refresh = () => {
    clearTimeout(timer);
    timer = undefined;
    for (const part of parts.values()) {
      finish(part);
    }
    const calm = isCalm();
    const best = calm || isHidden() ? undefined : winner();
    for (const part of parts.values()) {
      if (calm) {
        showCalm(part);
      } else if (part !== best?.part) {
        showStill(part);
      }
    }
    if (best) {
      showMoving(best.part, best.doing);
    }
    const wait = isHidden() ? undefined : nextChange(best?.doing);
    if (wait !== undefined && Number.isFinite(wait)) {
      timer = setTimeout(refresh, Math.max(0, Math.ceil(wait)));
    }
  };

  /** Follows what the face on screen holds. */
  const hold = (part: Part) => {
    const face = Array.from(part.faces).find(({ wants }) => wants.onScreen);
    const wanted = face ? face.wants.holds : (part.held?.gesture ?? null);
    if (wanted === (part.held?.gesture ?? null)) {
      return;
    }
    if (part.held) {
      part.lastHeld = { at: now(), gesture: part.held.gesture };
    }
    const { lastHeld } = part;
    const isKnown =
      lastHeld?.gesture === wanted && now() - lastHeld.at < SAME_NEWS_MILLIS;
    part.held =
      wanted === null
        ? undefined
        : act(wanted, isKnown || face?.wants.quietly === true);
  };

  return {
    /** A face came to the page. It says when what it wants changes. */
    enter: (name: string, wants: FaceWants) => {
      const part = partOf(name);
      const face = { wants };
      part.faces.add(face);
      hold(part);
      refresh();
      return {
        change: (next: Partial<FaceWants>) => {
          face.wants = { ...face.wants, ...next };
          hold(part);
          refresh();
        },
        leave: () => {
          part.faces.delete(face);
          refresh();
        },
      };
    },
    /** Another text is in the editor, so nobody is typing in it yet. */
    opened: () => {
      typedAt = Number.NEGATIVE_INFINITY;
      if (writer !== undefined) {
        partOf(writer).writing = undefined;
      }
      refresh();
    },
    /**
     * Does something once. News nobody asked for is dropped if someone is
     * typing or if something more important has the turn.
     */
    play: (name: string, gesture: Gesture) => {
      const isNews = rankOf(name, gesture) === RANK.news;
      if ((isNews && !isQuiet()) || (gesture === "flight" && isCalm())) {
        return;
      }
      const part = partOf(name);
      // Two reasons for the same nod are one nod. Another tap is another flight.
      if (isNews && part.once?.gesture === gesture) {
        return;
      }
      part.once = act(gesture);
      refresh();
    },
    /** Something outside changed: the window, a sheet or a preference. */
    refresh,
    /** The person touched the page or pressed a key, which wakes him up. */
    touched: () => {
      touchedAt = now();
      for (const part of parts.values()) {
        if (part.idle?.gesture === "nap") {
          part.idle = undefined;
          refresh();
        }
      }
    },
    typed: ({ blank }: { readonly blank: boolean }) => {
      typedAt = now();
      touchedAt = typedAt;
      for (const part of parts.values()) {
        part.once = undefined;
        part.idle = undefined;
        if (part.held?.began !== undefined) {
          part.held.over = true;
        }
      }
      if (writer !== undefined) {
        const part = partOf(writer);
        part.writing = blank ? undefined : (part.writing ?? act("writing"));
      }
      refresh();
    },
    /** Hears what a place shows, now and whenever it changes. */
    watch: (name: string, watcher: (performance: Performance) => void) => {
      const part = partOf(name);
      part.watchers.add(watcher);
      watcher(part.shown);
      return () => {
        part.watchers.delete(watcher);
      };
    },
  };
};

export type Stage = ReturnType<typeof makeStage>;
