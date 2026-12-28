import type {
  Collection,
  CollectionColor,
  CollectionSymbol,
  NewCollection,
} from "@pingo/domain";
import { CollectionIcon, CollectionName } from "@pingo/domain";
import { Schema } from "effect";
import { nameOf } from "#browsers/list-browsers";
import type { IconName } from "#icons";
import { text } from "#text";

/** Where a **Note** goes, and who sees it there, ready to show. */
export interface Destination {
  readonly color: string;
  readonly icon: IconName;
  /** `null` is the **Inbox**. */
  readonly id: string | null;
  readonly name: string;
  /** The utility that tints the card of a **Note** in it. */
  readonly paper: string | undefined;
  readonly shared: boolean;
  /** Who can see it, in words. */
  readonly visibility: string;
}

const colors: Record<CollectionColor, string> = {
  blue: "text-collection-blue",
  green: "text-collection-green",
  olive: "text-collection-olive",
  pink: "text-collection-pink",
  violet: "text-collection-violet",
};

const papers: Record<CollectionColor, string> = {
  blue: "paper [--collection:var(--collection-blue)]",
  green: "paper [--collection:var(--collection-green)]",
  olive: "paper [--collection:var(--collection-olive)]",
  pink: "paper [--collection:var(--collection-pink)]",
  violet: "paper [--collection:var(--collection-violet)]",
};

/** The utility that colors the icon of a **Collection**. */
export const colorOf = (color: CollectionColor): string => colors[color];

const inbox: Destination = {
  color: "text-soft",
  icon: "inbox",
  id: null,
  name: text.inbox,
  paper: undefined,
  shared: false,
  visibility: text.onlyPersonal,
};

/** Whether a work browser sees it. The news that a grant expired may be late. */
export const isShared = ({ sharedUntil }: Pick<Collection, "sharedUntil">) =>
  sharedUntil !== null && sharedUntil > Date.now();

/** The icon of a **Collection**, also from a server with only the first three. */
export const symbolOf = ({
  icon,
  symbol = icon,
}: Pick<Collection, "icon" | "symbol">): CollectionSymbol => symbol;

const isFirst = Schema.is(CollectionIcon);
/** What an app from before `CollectionSymbol` draws instead of it. */
export const iconFor = (symbol: CollectionSymbol): CollectionIcon =>
  isFirst(symbol) ? symbol : "briefcase";

/** On which browser work sees it, in words that fit in one line. */
const seenIn = ({ seenBy = [] }: Pick<Collection, "seenBy">) => {
  const [last, ...others] = seenBy;
  return last
    ? text.visibleOn(nameOf(last), others.length)
    : text.visibleAtWork;
};

const describe = (collection: Collection): Destination => {
  const { color, id, name, sharedUntil } = collection;
  const shared = isShared({ sharedUntil });
  return {
    color: colors[color],
    icon: symbolOf(collection),
    id,
    name,
    paper: papers[color],
    shared,
    visibility: shared ? seenIn(collection) : text.onlyPersonal,
  };
};

/** Everywhere a **Note** can go. */
export const destinationsFrom = (
  collections: readonly Collection[]
): readonly Destination[] => [inbox, ...collections.map(describe)];

/** The destination with this ID. One not heard of yet makes no promises. */
export const destinationOf = (
  collections: readonly Collection[],
  id: string | null
): Destination =>
  destinationsFrom(collections).find((place) => place.id === id) ?? {
    ...inbox,
    icon: "briefcase",
    id,
    name: text.collection,
    visibility: text.connecting,
  };

/** The names of these **Collections**, in the order they always have. */
export const namesOf = (
  collections: readonly Collection[],
  ids: readonly string[]
) => collections.filter(({ id }) => ids.includes(id)).map(({ name }) => name);

const icons: readonly CollectionIcon[] = ["briefcase", "bulb", "book"];
const palette: readonly CollectionColor[] = [
  "blue",
  "green",
  "olive",
  "violet",
  "pink",
];
const familiar: Record<string, readonly [CollectionIcon, CollectionColor]> = {
  ideas: ["bulb", "green"],
  ideias: ["bulb", "green"],
  leituras: ["book", "olive"],
  reading: ["book", "olive"],
  trabalho: ["briefcase", "blue"],
  work: ["briefcase", "blue"],
};

const isName = Schema.is(CollectionName);

/**
 * A new **Collection** from what the person typed, or `undefined` if it cannot
 * be a name. Its look comes from the name alone: one that depended on the other
 * Collections would tell a work browser that they exist.
 */
export const newCollection = (typed: string): NewCollection | undefined => {
  const name = typed.trim();
  if (!isName(name)) {
    return;
  }
  const sum = Array.from(name).reduce(
    (total, letter) => total + (letter.codePointAt(0) ?? 0),
    0
  );
  const [icon, color] = familiar[name.toLowerCase()] ?? [
    icons[sum % icons.length] ?? "briefcase",
    palette[sum % palette.length] ?? "blue",
  ];
  return { color, icon, name };
};
