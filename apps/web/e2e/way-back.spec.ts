import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { startNote } from "./computer.ts";
import { atOnce } from "./keys.ts";
import { seed } from "./people.ts";
import { atRest } from "./sheet.ts";

/**
 * What a person does, one letter each: `k` is Ctrl+K, `e` Escape, `E` a second
 * one before the page did anything about the first, `c` Enter to copy the first
 * result, and `d` and `l` a press on the destination and on the labels, which
 * leave the cursor in the text.
 */
const TO_THE_TEXT = [
  ["ke", "kk", "kc", "kE", "de", "le", "keke", "kkke"],
  ["kekk", "kekc", "kcke"],
  ["dede", "lele", "dkee", "kekeke"],
  ["deke", "kede", "dkE"],
];
/** These end with a dialog open, the one below in the last. */
const TO_A_DIALOG = [
  ["k", "d", "l", "kek", "ked"],
  ["dek", "dk", "dke"],
];

const bodyOf = (page: Page) => page.getByRole("textbox", { name: "Note text" });

const open = async (desktop: BrowserContext) => {
  const page = await desktop.newPage();
  await page.goto("/");
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await startNote(page);
  return page;
};

/**
 * Walks through every way to space the steps, and returns those that did not
 * leave the cursor where it belongs. It runs in the page, so the spacing does
 * not depend on how fast the test and the page talk.
 */
const lost = (page: Page, walks: readonly string[], end: "dialog" | "text") =>
  page.evaluate(
    async ({ end: wantedEnd, walks: all }) => {
      const START = "uma nota aberta";
      const text = document.querySelector<HTMLTextAreaElement>(
        "textarea[name=body]"
      );
      if (!text) {
        throw new Error("There is no note to write in.");
      }
      const frame = () => new Promise(requestAnimationFrame);
      const task = () =>
        new Promise((resolve) => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = resolve;
          port2.postMessage(null);
        });
      const twoFrames = () => frame().then(frame);
      type Pause = [string, () => Promise<unknown>];
      const pauses: Pause[] = [
        ["a task", task],
        ["a frame", frame],
      ];
      /** As the keyboard: a letter nobody stopped goes where the cursor is. */
      const press = (key: string, ctrlKey = false) => {
        const heard = (document.activeElement ?? document.body).dispatchEvent(
          new KeyboardEvent("keydown", {
            bubbles: true,
            cancelable: true,
            ctrlKey,
            key,
          })
        );
        if (heard && key.length === 1 && !ctrlKey) {
          document.execCommand("insertText", false, key);
        }
      };
      /** Presses what opens a dialog under the text. */
      const tap = (name: string) =>
        Array.from(
          document.querySelectorAll<HTMLElement>(
            `form button[aria-haspopup=dialog][aria-label^="${name}"]`
          )
        )
          .find((button) => button.checkVisibility())
          ?.click();
      const acts: Record<string, () => unknown> = {
        c: async () => {
          while (!document.querySelector("[role=option]")) {
            // biome-ignore lint/performance/noAwaitInLoops: one task at a time.
            await task();
          }
          press("Enter");
        },
        d: () => tap("Destination"),
        l: () => tap("Labels"),
        E: () => {
          press("Escape");
          press("Escape");
        },
        e: () => press("Escape"),
        k: () => press("k", true),
      };
      /** Until every dialog that closed is gone, and a little longer. */
      const settled = async () => {
        let still = 0;
        for (let at = 0; at < 200 && still < 4; at += 1) {
          // biome-ignore lint/performance/noAwaitInLoops: one frame at a time.
          await frame();
          const leaving = document.querySelector(
            "[role=dialog]:not([data-open])"
          );
          still = leaving ? 0 : still + 1;
        }
      };
      const openNow = () =>
        document.querySelectorAll("[role=dialog][data-open]").length;

      const failures: string[] = [];
      let count = 0;
      const walk = async (steps: string, gaps: Pause[]) => {
        text.focus();
        text.select();
        document.execCommand("insertText", false, START);
        text.setSelectionRange(4, 8);
        for (const [at, step] of Array.from(steps).entries()) {
          // biome-ignore lint/performance/noAwaitInLoops: one step at a time.
          await gaps[at - 1]?.[1]();
          await acts[step]?.();
        }
        // Every other time, a letter follows at once and takes the selection's
        // place.
        count += 1;
        const letter = wantedEnd === "text" && count % 2 === 0 ? "x" : "";
        if (letter) {
          await task();
          press(letter);
        }
        await settled();
        const now = document.activeElement;
        const outcome =
          wantedEnd === "text"
            ? [openNow(), now === text, text.selectionStart, text.selectionEnd]
            : [
                openNow() > 0,
                Boolean(now?.closest("[role=dialog][data-open]")),
              ];
        outcome.push(text.value as never);
        const inText = letter
          ? [0, true, 5, 5, "uma x aberta"]
          : [0, true, 4, 8, START];
        const wanted = wantedEnd === "text" ? inText : [true, true, START];
        if (JSON.stringify(outcome) !== JSON.stringify(wanted)) {
          const names = gaps.map(([name]) => name).join(", ");
          failures.push(`${steps} (${names})${letter}: ${outcome}`);
        }
        while (openNow() > 0) {
          press("Escape");
          // biome-ignore lint/performance/noAwaitInLoops: one dialog at a time.
          await settled();
        }
      };

      for (const steps of all) {
        const between = Array.from(steps.slice(1));
        const spacings = between.reduce<Pause[][]>(
          (some, _, at) =>
            // The longest walk repeats itself after the third step.
            at < 3
              ? some.flatMap((gaps) => pauses.map((gap) => [...gaps, gap]))
              : some.map((gaps) => [...gaps, ...gaps.slice(at - 2, at - 1)]),
          [[]]
        );
        spacings.push(between.map(() => ["two frames", twoFrames]));
        for (const gaps of spacings) {
          // biome-ignore lint/performance/noAwaitInLoops: one walk at a time.
          await walk(steps, gaps);
        }
      }
      return { count, failures };
    },
    { end, walks }
  );

test("a text has the cursor back however quickly dialogs open and close", async ({
  desktop,
}) => {
  await desktop.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed(desktop, ["um", "dois"]);
  const pages = await Promise.all(TO_THE_TEXT.map(() => open(desktop)));
  const found = await Promise.all(
    pages.map((page, at) => lost(page, TO_THE_TEXT[at] ?? [], "text"))
  );
  expect(found.flatMap(({ failures }) => failures)).toEqual([]);
});

test("an open dialog keeps the cursor from the text", async ({ desktop }) => {
  await seed(desktop, ["um", "dois"]);
  const pages = await Promise.all(TO_A_DIALOG.map(() => open(desktop)));
  const found = await Promise.all(
    pages.map((page, at) => lost(page, TO_A_DIALOG[at] ?? [], "dialog"))
  );
  expect(found.flatMap(({ failures }) => failures)).toEqual([]);
});

test("a closed dialog does not take the cursor from where the person went", async ({
  desktop,
}) => {
  await seed(desktop, ["um", "dois"]);
  const page = await open(desktop);
  const body = bodyOf(page);
  const title = page.getByRole("textbox", { name: "Optional title" });
  await body.fill("velha");

  /** A press that reaches the page together with the Escape before it. */
  const escapeAndPress = async (x: number, y: number) => {
    const mouse = await desktop.newCDPSession(page);
    const at = { button: "left", clickCount: 1, x, y } as const;
    await Promise.all([
      atOnce(page, "^k", "Escape"),
      mouse.send("Input.dispatchMouseEvent", { ...at, type: "mousePressed" }),
      mouse.send("Input.dispatchMouseEvent", { ...at, type: "mouseReleased" }),
    ]);
    await mouse.detach();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.evaluate(async () => {
      for (let drawn = 0; drawn < 4; drawn += 1) {
        // biome-ignore lint/performance/noAwaitInLoops: one frame at a time.
        await new Promise(requestAnimationFrame);
      }
    });
  };
  const box = await title.boundingBox();
  await escapeAndPress((box?.x ?? 0) + 5, (box?.y ?? 0) + 5);
  await expect(title).toBeFocused();
  // Nothing in the middle of the header takes the cursor.
  await body.focus();
  await escapeAndPress(500, 30);
  await expect(page.locator(":focus")).toHaveCount(0);

  await body.focus();
  await atOnce(page, "^k", "Escape", "^k");
  await expect(page.getByRole("option")).not.toHaveCount(0);
  await atOnce(page, "^Enter");
  await expect(page.locator("[data-scroller]:focus")).toHaveCount(1);
});

test("a tap outside a sheet gives the text its cursor back", async ({
  phone,
}) => {
  const app = await phone.newPage();
  await app.goto("/");
  const body = app.getByRole("textbox", { name: "Texto da nota" });
  await body.fill("uma nota");
  const picker = app.getByRole("dialog", { name: "Guardar em" });
  await app.getByRole("button", { name: "Destino:" }).tap();
  await atRest(picker);
  await app.touchscreen.tap(200, 60);
  await expect(picker).toBeHidden();
  await expect(body).toBeFocused();
  await app.keyboard.type(" e mais");
  await expect(body).toHaveValue("uma nota e mais");
});
