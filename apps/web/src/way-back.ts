import { Effect, Schema, Stream } from "effect";
import { Command, Mount } from "effect/ui";

/**
 * Who has the cursor once a dialog closes: whatever had it when the first one
 * opened, unless the person went somewhere else. This is the only owner of that
 * rule. The kit remembers what had the cursor each time a dialog opens, and
 * after a quick close and open that is nothing.
 */

type Field = HTMLInputElement | HTMLTextAreaElement;

interface Opened {
  /** An Escape closed it, and the page shows it a moment later. */
  escaping: boolean;
  /** What had the cursor. Nothing, if the person had left every field. */
  from: HTMLElement | undefined;
  readonly layer: HTMLElement;
}

/** The open dialogs, the one on top last. */
const opened: Opened[] = [];
/** The ones that closed and may still be there, on their way out. */
const closed = new Set<HTMLElement>();
/** The cursor is on its way back to this. */
let returning: { readonly to: HTMLElement } | undefined;
/** Keys typed on the way, for the field at the end of it. */
let kept: { readonly field: Field; readonly keys: string[] } | undefined;
/** Something is being pressed, which moves the cursor when it ends. */
let pressing = false;
/** The dialog that the last press began in. */
let pressedIn: HTMLElement | undefined;

const isField = (node: Element | undefined): node is Field =>
  node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement;

/** What has the cursor. A dialog that closed cannot have it for long. */
const holder = () => {
  const { activeElement, body } = document;
  return activeElement instanceof HTMLElement &&
    activeElement !== body &&
    !Array.from(closed).some((layer) => layer.contains(activeElement))
    ? activeElement
    : undefined;
};

const keep = (field: Element | undefined) => {
  if (isField(field) && kept?.field !== field) {
    kept = { field, keys: [] };
  }
};

/** Writes as the keyboard does, so whoever listens to the field hears it. */
const writeKept = () => {
  if (!kept) {
    return;
  }
  const { field, keys } = kept;
  kept = undefined;
  for (const data of field.isConnected && !field.readOnly ? keys : []) {
    field.setRangeText(
      data,
      field.selectionStart ?? field.value.length,
      field.selectionEnd ?? field.value.length,
      "end"
    );
    field.dispatchEvent(
      new InputEvent("input", { bubbles: true, data, inputType: "insertText" })
    );
  }
};

const end = () => {
  returning = undefined;
  writeKept();
};

/** Ends the return once the cursor is there, or anywhere the person took it. */
const look = () => {
  if (returning && holder()) {
    end();
  }
};

const step = () => {
  look();
  if (!returning) {
    return;
  }
  const { to } = returning;
  if (!to.checkVisibility({ visibilityProperty: true })) {
    // Its note left the screen.
    end();
  } else if (!(pressing || to.closest("[inert]"))) {
    to.focus({ preventScroll: true });
    end();
  }
};

const follow = (way: typeof returning) => {
  if (way && returning === way) {
    step();
    requestAnimationFrame(() => follow(way));
  }
};

const enter = (layer: HTMLElement) => {
  const from = returning?.to ?? holder();
  end();
  closed.delete(layer);
  opened.push({ escaping: false, from, layer });
};

/** Where the cursor was in a dialog, or starts if it had no time to get there. */
const placeIn = (layer: HTMLElement, from: HTMLElement | undefined) =>
  from && layer.contains(from)
    ? from
    : (layer.querySelector<HTMLElement>("[autofocus]") ??
      layer.querySelector<HTMLElement>("[role=dialog]") ??
      undefined);

const goBack = (from: HTMLElement | undefined) => {
  const below = opened.at(-1)?.layer;
  const to = below ? placeIn(below, from) : from;
  if (to) {
    keep(to);
    returning = { to };
    follow(returning);
  } else {
    end();
  }
};

const leave = (layer: HTMLElement) => {
  const at = opened.findIndex((dialog) => dialog.layer === layer);
  const [left] = at < 0 ? [] : opened.splice(at, 1);
  if (!left) {
    return;
  }
  closed.add(layer);
  const above = opened[at];
  if (above) {
    // It took the cursor from the one that closed under it.
    above.from = left.from;
  } else {
    goBack(left.from);
  }
  // On its way out it hears no key.
  const { activeElement } = document;
  if (activeElement instanceof HTMLElement && layer.contains(activeElement)) {
    activeElement.blur();
  }
};

const afterFrames = (count: number, act: () => void) => {
  requestAnimationFrame(count > 1 ? () => afterFrames(count - 1, act) : act);
};

/**
 * Closes one dialog for each Escape. The kit looks for the one on top too, but
 * a moment later, when the next Escape may already be there.
 */
const onEscape = (event: KeyboardEvent) => {
  event.preventDefault();
  event.stopImmediatePropagation();
  const dialog = opened.findLast(({ escaping }) => !escaping);
  if (dialog) {
    dialog.escaping = true;
    keep(dialog.from);
    dialog.layer.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    afterFrames(2, () => {
      // It opened again before the page drew it closed.
      if (opened.includes(dialog)) {
        dialog.escaping = false;
        writeKept();
      }
    });
  }
};

const onKeyDown = (event: KeyboardEvent) => {
  const { isComposing, key, target } = event;
  if (opened.some(({ layer }) => layer === target)) {
    // `onEscape` sent it to the one dialog it closes.
    return;
  }
  if (key === "Escape" && !isComposing && opened.length > 0) {
    onEscape(event);
    return;
  }
  const shortcut =
    (event.ctrlKey || event.metaKey) && !event.getModifierState("AltGraph");
  // A letter, a sign or a space. The name of any other key is longer.
  if (kept && !(shortcut || isComposing) && Array.from(key).length === 1) {
    event.preventDefault();
    event.stopImmediatePropagation();
    kept.keys.push(key);
  }
};

/** Follows the cursor and the presses while there is a dialog to come from. */
const listen = () => {
  const options = { capture: true };
  window.addEventListener("keydown", onKeyDown, options);
  document.addEventListener("focusin", look, options);
  window.addEventListener(
    "pointerdown",
    ({ target }) => {
      pressing = true;
      pressedIn = opened.find(
        ({ layer }) => target instanceof Node && layer.contains(target)
      )?.layer;
    },
    options
  );
  const release = () => {
    pressing = false;
  };
  window.addEventListener("pointerup", release, options);
  window.addEventListener("pointercancel", release, options);
  window.addEventListener(
    "mousedown",
    (event) => {
      // A tap closes a dialog as it begins, and moves the cursor as it ends.
      if (pressedIn && closed.has(pressedIn)) {
        event.preventDefault();
      }
    },
    options
  );
  // Last, to know whether anyone kept this press from moving the cursor.
  window.addEventListener("mousedown", ({ defaultPrevented }) => {
    if (returning && !defaultPrevented) {
      end();
    }
  });
};

export const isEscape = (event: { composing: boolean; key: string }) =>
  event.key === "Escape" && !event.composing;

let listening = false;

/**
 * Goes on the element around a dialog, which passes `finalFocus: false` to the
 * kit and closes when this element hears `isEscape`. It runs before the kit
 * moves the cursor.
 */
export const WayBack = Mount.makeStream(
  "WayBack",
  { args: { open: Schema.Boolean }, beforeCommit: true },
  (layer: HTMLElement, _, changes) =>
    Stream.unwrap(
      Effect.gen(function* () {
        if (!listening) {
          listening = true;
          listen();
        }
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            leave(layer);
            closed.delete(layer);
          })
        );
        return changes.pipe(
          Stream.map(({ open }) => open),
          Stream.changes,
          Stream.tap((open) =>
            Effect.sync(() => (open ? enter(layer) : leave(layer)))
          ),
          Stream.drain
        );
      })
    )
);

/** The dialog is about to close: what is typed from now on is for the text. */
export const KeepKeys = Command.make("KeepKeys", {}, () =>
  Effect.sync(() => keep(opened.at(-1)?.from))
);

/** The dialog stays open after all, and so does its own field. */
export const StayInDialog = Command.make("StayInDialog", {}, () =>
  Effect.sync(writeKept)
);

/** The person goes on to somewhere else, which takes the cursor by itself. */
export const GoOn = Command.make("GoOn", {}, () =>
  Effect.sync(() => {
    for (const dialog of opened) {
      dialog.from = undefined;
    }
    end();
  })
);
