import { Schema } from "effect";

/** Chosen by the browser that creates the **Collection**. */
export const CollectionId = Schema.String.check(Schema.isUUID());

const MAX_NAME_CHARACTERS = 60;

/** A name to show. Never blank, because it tells people where text goes. */
export const CollectionName = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isNonEmpty(),
  Schema.isMaxLength(MAX_NAME_CHARACTERS)
);

/** How a **Collection** is told apart at a glance. */
export const CollectionIcon = Schema.Literals(["book", "briefcase", "bulb"]);
export type CollectionIcon = typeof CollectionIcon.Type;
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
};

export const NewCollection = Schema.Struct(appearance);
export type NewCollection = typeof NewCollection.Type;

/** The owner has as many **Collections** as one may have. */
export class CollectionsFull extends Schema.TaggedError<CollectionsFull>()(
  "CollectionsFull",
  {},
  { httpApiStatus: 409 }
) {}

/** A **Collection** as the receiving **Session** may know it. */
export const Collection = Schema.Struct({
  ...appearance,
  id: CollectionId,
  /**
   * When the last **Restricted Session** that sees it expires. `null` while
   * only personal browsers do. A **Restricted Session** only learns its own.
   */
  sharedUntil: Schema.NullOr(Schema.Number),
});
export type Collection = typeof Collection.Type;
