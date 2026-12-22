// biome-ignore-all lint/style/noExcessiveClassesPerFile: an error of the contract is one short class.
import { Schema } from "effect";

const MAX_NAME_CHARACTERS = 40;
/** The most **Labels** of one **Note**. */
export const MAX_LABELS = 20;

const SPACES = /\s+/gu;
const ONE_LINE = /^(?:[^\s\p{Cc}]| (?! ))+$/u;

/**
 * A **Label**. Its name is all that anybody is told of it: an ID that one
 * browser knows and another does not would say that it existed before.
 */
export const LabelName = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isNonEmpty(),
  Schema.isMaxLength(MAX_NAME_CHARACTERS),
  Schema.isPattern(ONE_LINE)
);
const isName = Schema.is(LabelName);

/** The **Label** that a person typed, or `undefined` if it cannot be one. */
export const labelFrom = (typed: string): string | undefined => {
  const name = typed.normalize("NFC").replace(SPACES, " ").trim();
  return isName(name) ? name : undefined;
};

/**
 * What tells one **Label** from another. Case does not. An accent does, because
 * it makes another word.
 */
export const labelKeyOf = (name: string): string =>
  name.normalize("NFC").toLowerCase();

export const sameLabel = (a: string, b: string): boolean =>
  labelKeyOf(a) === labelKeyOf(b);

const names = Schema.Array(LabelName).check(Schema.isMaxLength(MAX_LABELS));

/**
 * What a person did to the **Labels** of a **Note**, not how they are now. Two
 * browsers that add one each then both get theirs. A name that nobody used
 * before is a new **Label**.
 */
export const NoteLabelChange = Schema.Struct({
  add: names,
  operationId: Schema.String.check(Schema.isUUID()),
  remove: names,
});
export type NoteLabelChange = typeof NoteLabelChange.Type;

export const LabelRename = Schema.Struct({ from: LabelName, to: LabelName });
export type LabelRename = typeof LabelRename.Type;

/** What happened to the **Labels**, as the receiving **Session** may know it. */
export const LabelNews = Schema.Struct({
  /** Every one there is, used or not. Only for a personal browser. */
  all: Schema.optionalKey(Schema.Array(LabelName)),
  /** No **Note** has it any more, and nothing else says so. */
  removed: Schema.optionalKey(LabelName),
  /** Every **Note** that had `from` has `to` now. */
  renamed: Schema.optionalKey(LabelRename),
});
export type LabelNews = typeof LabelNews.Type;

/** There is no such **Label**. Another browser may have changed it. */
export class LabelGone extends Schema.TaggedError<LabelGone>()(
  "LabelGone",
  {},
  { httpApiStatus: 404 }
) {}

/** Another **Label** has this name. Nobody asked to make them one. */
export class LabelTaken extends Schema.TaggedError<LabelTaken>()(
  "LabelTaken",
  {},
  { httpApiStatus: 409 }
) {}
