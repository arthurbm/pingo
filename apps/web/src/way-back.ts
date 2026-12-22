import { Effect } from "effect";
import { Command } from "effect/ui";

/** Every browser gives the cursor back much sooner than this. */
const LIMIT_MILLIS = 1000;

/** The text that had the cursor when a dialog opened. */
let left: HTMLTextAreaElement | undefined;
/** Ends the wait for the cursor, if there is one. */
let arrive: (() => void) | undefined;

const isField = (node: EventTarget | null) =>
  node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement;

const remember = () => {
  const { activeElement } = document;
  if (activeElement instanceof HTMLTextAreaElement) {
    left = activeElement;
  } else if (!arrive) {
    left = undefined;
  }
};

/** Writes as the keyboard does, so whoever listens to the field hears it. */
const write = (field: HTMLTextAreaElement, keys: readonly string[]) => {
  for (const data of field.isConnected && !field.readOnly ? keys : []) {
    field.setRangeText(data, field.selectionStart, field.selectionEnd, "end");
    field.dispatchEvent(
      new InputEvent("input", { bubbles: true, data, inputType: "insertText" })
    );
  }
};

const keepKeys = () => {
  arrive?.();
  const field = left;
  if (!field) {
    return;
  }
  const keys: string[] = [];
  const waiting = new AbortController();
  const listening = { capture: true, signal: waiting.signal };
  const end = () => {
    clearTimeout(limit);
    waiting.abort();
    arrive = undefined;
    write(field, keys);
  };
  const limit = setTimeout(end, LIMIT_MILLIS);
  arrive = end;
  window.addEventListener(
    "keydown",
    (event) => {
      const { key } = event;
      const shortcut =
        (event.ctrlKey || event.metaKey) && !event.getModifierState("AltGraph");
      // A letter, a sign or a space. The name of any other key is longer.
      if (!(shortcut || event.isComposing) && Array.from(key).length === 1) {
        event.preventDefault();
        event.stopImmediatePropagation();
        keys.push(key);
      }
    },
    listening
  );
  document.addEventListener(
    "focusin",
    ({ target }) => {
      if (isField(target)) {
        end();
      }
    },
    listening
  );
};

/** Notes which text a dialog takes the cursor from. */
export const LeaveText = Command.make("LeaveText", {}, () =>
  Effect.sync(remember)
);

/**
 * A closed dialog gives the cursor back one frame later, and until then a key
 * has nowhere to go. This keeps what is typed in between and writes it in the
 * text that the person came from.
 */
export const ReturnToText = Command.make("ReturnToText", {}, () =>
  Effect.sync(keepKeys)
);

/** The dialog stays open after all, and so does its own field. */
export const StayInDialog = Command.make("StayInDialog", {}, () =>
  Effect.sync(() => arrive?.())
);
