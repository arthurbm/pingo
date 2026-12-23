// biome-ignore-all lint/style/noExcessiveClassesPerFile: an error of the contract is one short class.
import { Schema } from "effect";
import { BrowserDescription } from "./browser-description.ts";

/** Chosen by the browser that creates the **Collection**. */
export const CollectionId = Schema.String.check(Schema.isUUID());

const MAX_NAME_CHARACTERS = 60;

/** A name to show. Never blank, because it tells people where text goes. */
export const CollectionName = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isNonEmpty(),
  Schema.isMaxLength(MAX_NAME_CHARACTERS)
);

/**
 * How a **Collection** is told apart at a glance. This list never grows: apps
 * and Workers from before `CollectionSymbol` refuse whatever is not in it.
 */
export const CollectionIcon = Schema.Literals(["book", "briefcase", "bulb"]);
export type CollectionIcon = typeof CollectionIcon.Type;
/** The icon to show, in an app that knows of more than those three. */
export const CollectionSymbol = Schema.Literals([
  ...CollectionIcon.literals,
  "cap",
  "cart",
  "chat",
  "code",
  "globe",
  "heart",
  "house",
  "music",
  "people",
]);
export type CollectionSymbol = typeof CollectionSymbol.Type;
export const CollectionColor = Schema.Literals([
  "blue",
  "green",
  "olive",
  "pink",
  "violet",
]);
export type CollectionColor = typeof CollectionColor.Type;

const appearance = {
  color: CollectionColor,
  icon: CollectionIcon,
  name: CollectionName,
  /** Shown instead of `icon`. Without it, `icon` is the one. */
  symbol: Schema.optionalKey(CollectionSymbol),
};

export const NewCollection = Schema.Struct(appearance);
export type NewCollection = typeof NewCollection.Type;

/** What changes about a **Collection**. The rest stays as it is. */
export const CollectionChange = Schema.Struct({
  color: Schema.optionalKey(CollectionColor),
  /** Comes first wherever the owner chooses one. */
  favorite: Schema.optionalKey(Schema.Boolean),
  icon: Schema.optionalKey(CollectionIcon),
  name: Schema.optionalKey(CollectionName),
  symbol: Schema.optionalKey(CollectionSymbol),
});
export type CollectionChange = typeof CollectionChange.Type;

/** There is no such **Collection**. Another browser may have deleted it. */
export class CollectionGone extends Schema.TaggedError<CollectionGone>()(
  "CollectionGone",
  {},
  { httpApiStatus: 404 }
) {}

/** The owner has as many **Collections** as one may have. */
export class CollectionsFull extends Schema.TaggedError<CollectionsFull>()(
  "CollectionsFull",
  {},
  { httpApiStatus: 409 }
) {}

/** A **Collection** as the receiving **Session** may know it. */
export const Collection = Schema.Struct({
  ...appearance,
  /** One of those that come first. Absent if it is not. */
  favorite: Schema.optionalKey(Schema.Boolean),
  id: CollectionId,
  /**
   * The browsers of the **Restricted Sessions** that see it, the last used
   * first. Absent without any, and a **Restricted Session** is never told.
   */
  seenBy: Schema.optionalKey(Schema.Array(BrowserDescription)),
  /**
   * When the last **Restricted Session** that sees it expires. `null` while
   * only personal browsers do. A **Restricted Session** only learns its own.
   */
  sharedUntil: Schema.NullOr(Schema.Number),
});
export type Collection = typeof Collection.Type;
