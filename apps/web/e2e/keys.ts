import type { Page } from "@playwright/test";

const CONTROL = 2;
const codes: Record<string, number> = { Enter: 13, Escape: 27 };

/**
 * Presses keys with nothing in between, each one before the page shows what the
 * last one did. `^k` is Ctrl+K.
 */
export const atOnce = async (page: Page, ...presses: readonly string[]) => {
  const keyboard = await page.context().newCDPSession(page);
  const sent = presses.flatMap((press) => {
    const control = press.length > 1 && press.startsWith("^");
    const key = control ? press.slice(1) : press;
    const letter = key.length === 1;
    const typed = key === "Enter" ? "\r" : key;
    const event = {
      code: letter ? `Key${key.toUpperCase()}` : key,
      key,
      modifiers: control ? CONTROL : 0,
      windowsVirtualKeyCode: codes[key] ?? key.toUpperCase().charCodeAt(0),
    };
    const writes = !control && (letter || key === "Enter");
    return [
      keyboard.send("Input.dispatchKeyEvent", {
        ...event,
        type: writes ? "keyDown" : "rawKeyDown",
        ...(writes ? { text: typed } : {}),
      }),
      keyboard.send("Input.dispatchKeyEvent", { ...event, type: "keyUp" }),
    ];
  });
  await Promise.all(sent);
  await keyboard.detach();
};
