import { Context, Layer } from "effect";

/** Longer than a keyboard takes to finish a word, shorter than a person takes. */
const LATE_MILLIS = 500;

/**
 * Text a phone keyboard delivers after **+**.
 *
 * Keyboards hold the word being typed or dictated and hand it over when they
 * please. On **+** the focus moves to a new text area, which ends that word in
 * the old **Note**, so it is already saved there. Some keyboards still insert
 * it once more, and by then the new **Note** has the cursor.
 *
 * Nothing in the browser's events says which **Note** the text was meant for.
 * So only an exact repetition is dropped: the very first thing the new **Note**
 * receives, inserted whole and at once, equal to the word that the old one just
 * kept. Anything else might be new, such as a corrected ending or the next
 * word, and stays in the new **Note**. A word in the wrong **Note** can be
 * fixed. A lost one cannot.
 */
export class LateText extends Context.Service<
  LateText,
  {
    /** A keyboard finished `word` in a field. */
    readonly finished: (word: string) => void;
    /** Whether the first text of an empty field only repeats that word. */
    readonly repeats: (event: Event, text: string) => boolean;
  }
>()("pingo/LateText") {
  static readonly layer = Layer.sync(LateText, () => {
    let last = { at: Number.NEGATIVE_INFINITY, word: "" };
    return {
      finished: (word) => {
        last = { at: performance.now(), word };
      },
      repeats: (event, text) =>
        event instanceof InputEvent &&
        event.inputType === "insertText" &&
        !event.isComposing &&
        // One letter is what a quick person types next.
        text.length > 1 &&
        text === last.word &&
        performance.now() - last.at < LATE_MILLIS,
    };
  });
}
