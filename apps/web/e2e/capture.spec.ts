import type { BrowserContext, Page, Route } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { startNote } from "./computer.ts";
import { keptOnDevice } from "./device.ts";

const WRITES = "**/api/notes/*";
const PENDING = /Pendente/u;
const MINUTE = 60_000;
/** The script of the app, in its page. */
const INDEX = /\/assets\/index-[\w-]+\.js/u;

/** Opens the app and waits until it could open again without a connection. */
const openPersonal = async (
  browser: BrowserContext,
  /** Whether the test moves the clock of the page. */
  { clock = false } = {}
) => {
  const page = await browser.newPage();
  if (clock) {
    await page.clock.install();
  }
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(bodyOf(page)).toBeFocused();
  return page;
};

const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const plus = (page: Page) => page.getByRole("button", { name: "Nova nota" });
const rows = (page: Page) => page.getByRole("listitem");
const saved = (page: Page) =>
  page.getByRole("status").getByText("Salvo", { exact: true });
/** By role, because the editor just left stays in place, hidden. */
const statusWith = (page: Page, text: string) =>
  page.getByRole("status").filter({ hasText: text });
/** The mark on "Notas" says what became of the note just left. */
const mark = (page: Page, outcome: "kept" | "pending") =>
  page.locator(`[data-mark=${outcome}]:visible`);
const openList = (page: Page) =>
  page.getByRole("link", { exact: true, name: "Notas" }).tap();

/**
 * Acts while the page's clock stands still, until the server confirmed `text`.
 * The app waits two seconds before it says "pending", and a busy computer can
 * take longer to answer.
 */
const answered = async (
  page: Page,
  text: string,
  act: () => Promise<unknown>
) => {
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  const answer = page.waitForResponse(
    (response) =>
      response.ok() && Boolean(response.request().postData()?.includes(text))
  );
  await act();
  await answer;
  await page.clock.resume();
};

/** The page had its chance to show what just happened to it. */
const drawn = (page: Page) =>
  page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });

/** What a phone does when it needs memory: the page hears nothing about it. */
const killed = async (page: Page) => {
  await page.evaluate(() => {
    for (const farewell of ["visibilitychange", "pagehide"]) {
      window.addEventListener(
        farewell,
        (event) => event.stopImmediatePropagation(),
        { capture: true }
      );
    }
  });
  await page.close();
};

const signInAs = (browser: BrowserContext, owner: string) =>
  browser.addCookies([
    { domain: "localhost", name: "pingo-dev-owner", path: "/", value: owner },
  ]);

/** The notes the server has, as a new browser of the owner receives them. */
const serverNotes = async (browser: BrowserContext) => {
  const page = await browser.newPage();
  const snapshot = new Promise<string[]>((resolve) => {
    page.on("websocket", (socket) => {
      socket.on("framereceived", ({ payload }) => {
        const event = JSON.parse(String(payload));
        if (event._tag === "Snapshot") {
          resolve(event.notes.map(({ body }: { body: string }) => body));
        }
      });
    });
  });
  await page.goto("/notes");
  const notes = await snapshot;
  await page.close();
  return notes.sort();
};

test("the offline copy holds no private response and leaves the API alone", async ({
  phone,
}) => {
  const app = await openPersonal(phone);
  await app.keyboard.type("privado");
  await expect(saved(app)).toBeVisible();
  await app.reload();
  await expect(bodyOf(app)).toHaveValue("privado");

  const copied = await app.evaluate(async () => {
    const names = await caches.keys();
    const kept = await Promise.all(
      names.map(async (name) => (await caches.open(name)).keys())
    );
    return kept.flat().map(({ url }) => new URL(url).pathname);
  });
  expect(copied).toContain("/");
  expect(copied.filter((path) => path.startsWith("/api"))).toEqual([]);

  // A sign-in callback is a navigation too, and must reach the Worker.
  const callback = await app.goto("/api/browser");
  expect(callback?.fromServiceWorker()).toBe(false);
  expect(callback?.headers()["content-type"]).toContain("application/json");
});

test("the offline copy opens only the app's own screens", async ({ phone }) => {
  const app = await openPersonal(phone);
  // Pages the Worker writes, and where a sign-in ends.
  for (const path of ["/privacy", "/terms", "/sign-in?error=denied"]) {
    // biome-ignore lint/performance/noAwaitInLoops: One tab opens one page at a time.
    const response = await app.goto(path);
    expect(response?.fromServiceWorker(), path).toBe(false);
  }
  for (const path of ["/", "/notes", "/notes/some-note", "/trash"]) {
    // biome-ignore lint/performance/noAwaitInLoops: One tab opens one page at a time.
    const response = await app.goto(path);
    expect(response?.fromServiceWorker(), path).toBe(true);
  }
});

test("a personal browser can install Pingo", async ({ phone }) => {
  const app = await openPersonal(phone);
  const devtools = await phone.newCDPSession(app);

  const { data, errors } = await devtools.send("Page.getAppManifest");
  expect(errors).toEqual([]);
  const manifest = JSON.parse(data ?? "{}");
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/" });
  for (const { sizes, src } of manifest.icons) {
    // biome-ignore lint/performance/noAwaitInLoops: three small images.
    const size = await app.evaluate(async (url) => {
      const image = await createImageBitmap(await (await fetch(url)).blob());
      return `${image.width}x${image.height}`;
    }, src);
    expect(size).toBe(sizes);
  }
});

/** What the server says of a work browser. See work.spec.ts for a real one. */
const notPersonal = (browser: BrowserContext) =>
  browser.route("**/api/browser", (route) =>
    route.fulfill({
      json: {
        owner: "someone",
        personal: false,
        restricted: true,
        status: { _tag: "Restricted", expiresAt: Date.now() + 60_000 },
      },
    })
  );

/** Everything a page can leave on the device. */
const leftOnDevice = (page: Page) =>
  page.evaluate(async () => {
    const databases = await indexedDB.databases();
    const counted = await Promise.all(
      databases.map(
        ({ name = "" }) =>
          new Promise<number>((resolve) => {
            const opening = indexedDB.open(name);
            opening.addEventListener("success", () => {
              const { result } = opening;
              const stores = Array.from(result.objectStoreNames);
              const counting = result.transaction(stores);
              const counts = stores.map((store) =>
                counting.objectStore(store).count()
              );
              counting.addEventListener("complete", () => {
                result.close();
                resolve(counts.reduce((sum, count) => sum + count.result, 0));
              });
            });
          })
      )
    );
    return {
      caches: await caches.keys(),
      install: document.querySelector("link[rel=manifest]"),
      rows: counted,
      storage: Object.keys(localStorage),
      workers: (await navigator.serviceWorker.getRegistrations()).length,
    };
  });

/**
 * Installs the offline copy once more, as an update does, and returns how that
 * ended. Playwright cannot answer for a changed `/sw.js`, so it is the same one
 * for addresses that the app does not have.
 */
const installAgain = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register("/sw.js", {
      scope: "/installed-again/",
    });
    const worker = registration.installing;
    const outcome = await new Promise((resolve) => {
      worker?.addEventListener("statechange", () => {
        if (worker.state === "activated" || worker.state === "redundant") {
          resolve(worker.state);
        }
      });
    });
    await registration.unregister();
    return outcome;
  });

test("the offline copy only takes one whole version", async ({ phone }) => {
  const app = await openPersonal(phone);
  const page = new URL("/", app.url()).href;
  // Right after a deployment, the version from before may answer some requests:
  // with its own page, also for a file that it does not know.
  const mixes: [string, (route: Route) => Promise<void>][] = [
    [
      "**/assets/index-*.js",
      async (route) =>
        route.fulfill({ response: await route.fetch({ url: page }) }),
    ],
    [
      page,
      async (route) => {
        const response = await route.fetch();
        const body = (await response.text()).replace(
          INDEX,
          "/assets/index-before.js"
        );
        await route.fulfill({ body, response });
      },
    ],
  ];

  for (const [url, answer] of mixes) {
    // biome-ignore-start lint/performance/noAwaitInLoops: One mix after another.
    await phone.route(url, answer);
    expect(await installAgain(app), url).toBe("redundant");
    await phone.unroute(url);
    await app.reload();
    await expect(bodyOf(app)).toBeFocused();
    // biome-ignore-end lint/performance/noAwaitInLoops: One mix after another.
  }
  expect(await installAgain(app)).toBe("activated");
});

test("a browser that stops being personal removes what it kept", async ({
  phone,
}) => {
  const app = await openPersonal(phone);
  await app.keyboard.type("já está no servidor");
  await expect(saved(app)).toBeVisible();
  await expect
    .poll(() => leftOnDevice(app))
    .toMatchObject({ rows: [2], workers: 1 });
  await app.evaluate(() =>
    localStorage.setItem("pingo-appearance", '{"theme":"grafite"}')
  );

  await notPersonal(phone);
  await app.reload();

  await expect
    .poll(() => leftOnDevice(app).catch(() => undefined))
    .toEqual({ caches: [], install: null, rows: [0], storage: [], workers: 0 });
});

test("captures made offline survive a restart and arrive once", async ({
  desktop,
  phone,
}) => {
  const app = await openPersonal(phone);
  await phone.setOffline(true);
  await app.keyboard.type("primeira ideia");
  await plus(app).tap();
  await expect(bodyOf(app)).toHaveValue("");
  await expect(bodyOf(app)).toBeFocused();
  await app.keyboard.type("segunda ideia");
  await expect(statusWith(app, "Pendente. Sem conexão")).toBeVisible();
  await keptOnDevice(app, "segunda ideia");

  await killed(app);
  const again = await phone.newPage();
  await again.goto("/");

  await expect(bodyOf(again)).toBeFocused();
  await expect(bodyOf(again)).toHaveValue("segunda ideia");
  await openList(again);
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(2);
  await expect(again.getByText("Sem conexão.")).toBeVisible();

  await phone.setOffline(false);
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(0);
  await expect(rows(again)).toHaveCount(2);
  expect(await serverNotes(desktop)).toEqual([
    "primeira ideia",
    "segunda ideia",
  ]);
});

test("a killed app loses at most the last second and sends no duplicate", async ({
  desktop,
  phone,
}) => {
  const app = await openPersonal(phone);
  // The server applies the write and the phone never hears about it.
  await phone.route(WRITES, async (route) => {
    await route.fetch();
    await route.abort();
  });
  const applied = app.waitForRequest(WRITES);
  await app.keyboard.type("ditado que");
  await applied;
  await app.keyboard.type(" continua");
  await keptOnDevice(app, "ditado que continua");
  await killed(app);
  await phone.unroute(WRITES);

  const again = await phone.newPage();
  await again.goto("/");

  await expect(bodyOf(again)).toHaveValue("ditado que continua");
  await expect(saved(again)).toBeVisible();
  expect(await serverNotes(desktop)).toEqual(["ditado que continua"]);
});

test("a reload right after a word loses nothing, even behind a slow write", async ({
  phone,
}) => {
  const app = await openPersonal(phone);
  await app.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open("pingo");
        opening.addEventListener("success", () => {
          // A slow write: the ones after it wait until the page is leaving.
          const slow = opening.result.transaction("notes", "readwrite");
          let leaving = false;
          const hold = () => {
            slow
              .objectStore("notes")
              .count()
              .addEventListener("success", () => {
                resolve();
                if (!leaving) {
                  hold();
                }
              });
          };
          hold();
          document.addEventListener("visibilitychange", () => {
            leaving = true;
            slow.abort();
            // A page on its way out hears nothing more from its database.
            const until = performance.now() + 300;
            while (performance.now() < until) {
              // Busy.
            }
          });
        });
      })
  );
  const sent = app.waitForRequest(WRITES);
  await app.keyboard.type("uma palavra");
  // It leaves without waiting longer for the device, where it is still in line.
  await sent;
  await app.keyboard.type(" e outra");
  await app.reload();

  await expect(bodyOf(app)).toHaveValue("uma palavra e outra");
});

test("pending text waits for the owner who wrote it", async ({
  desktop,
  openBrowser,
  owner,
  phone,
}) => {
  const other = `${owner}-other`;
  const app = await openPersonal(phone);
  await phone.setOffline(true);
  await app.keyboard.type("segredo de quem escreveu");
  await keptOnDevice(app, "segredo de quem escreveu");

  // Someone else signs in on the same phone while the page is still open.
  await signInAs(phone, other);
  await phone.setOffline(false);
  await expect(statusWith(app, "Pendente. Entre de novo")).toBeVisible();
  const theirs = await phone.newPage();
  // It opens for whoever was here before, and again once the server says who
  // signed in. A tap in between is lost with the first page.
  const connected = theirs.waitForEvent("websocket", (socket) =>
    socket.url().endsWith(`owner=${other}`)
  );
  await theirs.goto("/");
  await connected;
  await expect(bodyOf(theirs)).toHaveValue("");
  await openList(theirs);
  await expect(theirs.getByText("Nenhuma nota aqui")).toBeVisible();
  await Promise.all([app.close(), theirs.close()]);
  expect(await serverNotes(await openBrowser(other))).toEqual([]);

  await signInAs(phone, owner);
  const back = await phone.newPage();
  await back.goto("/");
  await expect
    .poll(() => serverNotes(desktop), { timeout: 15_000 })
    .toEqual(["segredo de quem escreveu"]);
});

test("an expired login keeps capturing and sends once the owner is back", async ({
  desktop,
  owner,
  phone,
}) => {
  await (await openPersonal(phone)).close();
  await signInAs(phone, "");

  const app = await phone.newPage();
  await app.goto("/");
  await expect(bodyOf(app)).toBeFocused();
  await app.keyboard.type("escrita sem login");
  await expect(statusWith(app, "Pendente. Entre de novo")).toBeVisible();
  await openList(app);
  await expect(app.getByText("Sua entrada expirou.")).toBeVisible();
  await expect(app.getByText("guardado neste aparelho")).toBeVisible();
  await expect(rows(app).filter({ hasText: PENDING })).toHaveCount(1);

  await signInAs(phone, owner);
  // Coming back to the app tries again at once.
  await app.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  );
  await expect(rows(app).filter({ hasText: PENDING })).toHaveCount(0);
  expect(await serverNotes(desktop)).toEqual(["escrita sem login"]);
});

test("two windows never send the same pending text twice", async ({
  desktop,
  phone,
}) => {
  const first = await openPersonal(phone);
  await phone.setOffline(true);
  await first.keyboard.type("aberta aqui");
  await keptOnDevice(first, "aberta aqui");

  const second = await phone.newPage();
  await second.goto("/");
  await expect(bodyOf(second)).toHaveValue("");
  await first.close();
  await openList(second);
  await expect(rows(second).filter({ hasText: "aberta aqui" })).toBeVisible();

  await phone.setOffline(false);
  await expect(rows(second).filter({ hasText: PENDING })).toHaveCount(0);
  expect(await serverNotes(desktop)).toEqual(["aberta aqui"]);
});

/** Two windows of the phone, offline, with the same note open in both. */
const twoWindowsOffline = async (phone: BrowserContext, text: string) => {
  const first = await openPersonal(phone);
  await first.keyboard.type(text);
  await expect(saved(first)).toBeVisible();
  const second = await phone.newPage();
  await second.goto("/notes");
  await rows(second).filter({ hasText: text }).getByRole("link").first().tap();
  await second.getByRole("link", { name: "Editar" }).tap();
  await expect(bodyOf(second)).toHaveValue(text);
  await phone.setOffline(true);
  return { first, second };
};
/** Adds to the text at its end, and waits until the device has it. */
const addTo = async (page: Page, more: string) => {
  await bodyOf(page).focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(more);
  await keptOnDevice(page, more);
};

test("a window leaves alone what another one did not send", async ({
  desktop,
  phone,
}) => {
  const { first, second } = await twoWindowsOffline(phone, "lista");
  await addTo(second, " da segunda janela");
  // While it is open, each retry would write the text again.
  await killed(second);

  // The first window is done with that note, and keeps the next one instead.
  await first.bringToFront();
  await plus(first).tap();
  await first.keyboard.type("outra ideia");
  await keptOnDevice(first, "outra ideia");
  await killed(first);

  const again = await phone.newPage();
  await again.goto("/notes");
  await expect(
    rows(again).filter({ hasText: "lista da segunda janela" })
  ).toHaveCount(1);
  await phone.setOffline(false);
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(0);
  expect(await serverNotes(desktop)).toEqual([
    "lista da segunda janela",
    "outra ideia",
  ]);
});

test("the texts of two windows for one note both outlive them, once each", async ({
  desktop,
  phone,
}) => {
  const { first, second } = await twoWindowsOffline(phone, "lista");
  await addTo(second, " dois");
  await killed(second);
  await addTo(first, " um");
  await killed(first);

  // One that takes both over and dies before the device keeps anything of it.
  const brief = await phone.newPage();
  await brief.addInitScript(() => {
    const { transaction } = IDBDatabase.prototype;
    IDBDatabase.prototype.transaction = function (stores, mode, options) {
      if (options?.durability === "strict") {
        throw new DOMException("full", "QuotaExceededError");
      }
      return transaction.call(this, stores, mode, options);
    };
  });
  await brief.goto("/");
  // Whoever comes back finds the text of the window that they left last.
  await expect(bodyOf(brief)).toHaveValue("lista um");
  await openList(brief);
  await expect(rows(brief)).toHaveCount(2);
  await expect(statusWith(brief, "só nesta janela")).toBeVisible();
  await killed(brief);

  const again = await phone.newPage();
  await again.goto("/notes");
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(2);
  await phone.setOffline(false);
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(0);
  await again.close();
  expect(await serverNotes(desktop)).toEqual(["lista dois", "lista um"]);
  // Nothing is left to be sent once more.
  await (await phone.newPage()).goto("/notes");
  expect(await serverNotes(desktop)).toEqual(["lista dois", "lista um"]);
});

test("text the device refuses to keep can be copied and tried again", async ({
  phone,
}) => {
  await phone.grantPermissions(["clipboard-read", "clipboard-write"]);
  const app = await openPersonal(phone);
  await app.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    Object.assign(window, {
      freeSpace: () => {
        IDBObjectStore.prototype.put = put;
      },
    });
  });
  await phone.setOffline(true);
  await app.keyboard.type("não cabe");

  const notice = app.getByRole("alert");
  await expect(notice).toContainText("só nesta janela");
  await expect(bodyOf(app)).toHaveValue("não cabe");
  await expect(plus(app)).toBeInViewport({ ratio: 1 });
  await app.getByRole("button", { name: "Copiar meu texto" }).tap();
  await expect(app.getByText("Texto copiado")).toBeVisible();
  expect(await app.evaluate(() => navigator.clipboard.readText())).toBe(
    "não cabe"
  );

  // The app also tries again by itself, and the notice then leaves with its
  // button. With nothing in between, it is the button that keeps the text.
  await app
    .getByRole("button", { name: "Tentar de novo" })
    .evaluate((button: HTMLElement) => {
      (window as unknown as { freeSpace: () => void }).freeSpace();
      button.click();
    });
  await expect(notice).toBeHidden();
  await killed(app);
  const again = await phone.newPage();
  await again.goto("/");
  await expect(bodyOf(again)).toHaveValue("não cabe");
});

test("+ keeps the last keystroke and a double tap creates nothing", async ({
  desktop,
  phone,
}) => {
  const app = await openPersonal(phone);
  await app.keyboard.type("quase tud");
  // The last letter and the tap reach the page with nothing in between.
  await bodyOf(app).evaluate((node: HTMLTextAreaElement) => {
    node.setRangeText("o", node.value.length, node.value.length, "end");
    node.dispatchEvent(new InputEvent("input", { inputType: "insertText" }));
    const button = node
      .closest("form")
      ?.querySelector<HTMLButtonElement>('button[aria-label="Nova nota"]');
    button?.click();
    button?.click();
  });
  await expect(bodyOf(app)).toHaveValue("");
  await expect(bodyOf(app)).toBeFocused();
  await plus(app).tap();
  await plus(app).tap();
  await app.keyboard.type("outra");
  await expect(saved(app)).toBeVisible();

  expect(await serverNotes(desktop)).toEqual(["outra", "quase tudo"]);
});

test("Ctrl+Enter starts a private note from one being edited", async ({
  desktop,
}) => {
  const computer = await desktop.newPage();
  await computer.clock.install();
  await computer.goto("/");
  const body = await startNote(computer);
  await computer.keyboard.type("antiga");
  await computer.getByRole("link", { name: "Done" }).click();
  await computer.getByRole("link", { name: "antiga" }).click();
  await computer
    .getByRole("article")
    .getByRole("link", { name: "Edit" })
    .click();
  await expect(body).toBeFocused();
  await computer.keyboard.press("Home");
  await computer.keyboard.type("mais ");

  await answered(computer, "mais antiga", () =>
    computer.keyboard.press("ControlOrMeta+Enter")
  );

  await expect(body).toHaveValue("");
  await expect(body).toBeFocused();
  await expect(computer.getByText("Note kept")).toBeVisible();
  await computer.keyboard.type("nova");
  await computer.getByRole("link", { name: "Done" }).click();
  await expect(computer.getByRole("listitem")).toHaveCount(2);
  await expect(
    computer.getByRole("listitem").filter({ hasText: "mais antiga" })
  ).toBeVisible();
});

test("a word the keyboard delivers after + is never lost", async ({
  desktop,
  phone,
}) => {
  const app = await openPersonal(phone);
  const devtools = await phone.newCDPSession(app);
  /** Leaves a word unfinished in the keyboard and asks for another note. */
  const composeThenPlus = async (text: string) => {
    await devtools.send("Input.imeSetComposition", {
      selectionEnd: text.length,
      selectionStart: text.length,
      text,
    });
    await plus(app).tap();
    await expect(bodyOf(app)).toHaveValue("");
  };
  const insert = (text: string) => devtools.send("Input.insertText", { text });

  // The same word again: the first note has it, so the second stays empty.
  await app.keyboard.type("um ");
  await composeThenPlus("lembrete");
  await insert("lembrete");
  await expect(bodyOf(app)).toHaveValue("");

  // A different word may be new text. It stays where it landed.
  await app.keyboard.type("dois ");
  await composeThenPlus("recad");
  await insert("recado");
  await expect(bodyOf(app)).toHaveValue("recado");

  // Text for the old text area is saved in the old note.
  await app.keyboard.type(" três");
  const old = await bodyOf(app).elementHandle();
  await plus(app).tap();
  await expect(bodyOf(app)).toHaveValue("");
  await old?.evaluate((node) => {
    (node as HTMLTextAreaElement).value += " atrasado";
    node.dispatchEvent(new InputEvent("input", { inputType: "insertText" }));
  });

  await expect
    .poll(() => serverNotes(desktop))
    .toEqual(["dois recad", "recado três atrasado", "um lembrete"]);
});

test("+ confirms what was kept, and only calls it kept once it is", async ({
  phone,
}) => {
  const app = await openPersonal(phone, { clock: true });
  await app.keyboard.type("guardada");
  await answered(app, "guardada", async () => {
    await plus(app).tap();
    await app.keyboard.type("já dá para escrever");
  });
  await expect(mark(app, "kept")).toBeVisible();
  await expect(bodyOf(app)).toHaveValue("já dá para escrever");
  await expect(mark(app, "kept")).toBeHidden();

  await app.evaluate(() => {
    const seen = new Set<string | undefined>();
    Object.assign(window, { seen });
    new MutationObserver(() => {
      for (const node of document.querySelectorAll<HTMLElement>(
        "[data-mark]"
      )) {
        seen.add(node.dataset.mark);
      }
    }).observe(document.body, { attributes: true, subtree: true });
  });
  await phone.setOffline(true);
  await app.keyboard.type(" offline");
  await plus(app).tap();
  await expect(
    app.getByRole("status").getByText("1 nota pendente")
  ).toBeVisible();
  await app.clock.fastForward(2500);
  // Only this editor is left on screen. The other one took its mark with it.
  await expect(mark(app, "pending")).toHaveCount(1);
  expect(
    await app.evaluate(() =>
      Array.from((window as unknown as { seen: Set<string> }).seen)
    )
  ).not.toContain("kept");
});

/** Moves the page's clock, as if the phone had stayed in a pocket. */
const later = (page: Page, millis: number) =>
  page.addInitScript((ahead) => {
    const now = Date.now.bind(Date);
    Date.now = () => now() + ahead;
  }, millis);

test("coming back within 15 minutes restores the note and the caret", async ({
  phone,
}) => {
  const app = await openPersonal(phone);
  await app.keyboard.type("linha\n".repeat(60));
  await bodyOf(app).evaluate((node: HTMLTextAreaElement) => {
    node.setSelectionRange(200, 205);
    node.scrollTop = 750;
  });
  await keptOnDevice(app, "linha");
  await keptOnDevice(app, '"scroll":750', "places");
  await killed(app);

  const soon = await phone.newPage();
  await later(soon, 14 * MINUTE);
  await soon.goto("/");

  await expect(bodyOf(soon)).toBeFocused();
  await expect(bodyOf(soon)).toHaveValue("linha\n".repeat(60));
  expect(
    await bodyOf(soon).evaluate((node: HTMLTextAreaElement) => [
      node.selectionStart,
      node.selectionEnd,
      node.scrollTop,
    ])
  ).toEqual([200, 205, 750]);
  await killed(soon);

  const late = await phone.newPage();
  await later(late, 30 * MINUTE);
  await late.goto("/");
  await expect(bodyOf(late)).toBeFocused();
  await expect(bodyOf(late)).toHaveValue("");
  await openList(late);
  await expect(rows(late)).toHaveCount(1);
});

/** What the browser reports when the app leaves the screen and returns. */
const away = async (page: Page, millis: number) => {
  const turn = (state: "hidden" | "visible", ahead: number) =>
    page.evaluate(
      ([visibility, more]) => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          value: visibility,
        });
        const now = Date.now.bind(Date);
        Date.now = () => now() + more;
        document.dispatchEvent(new Event("visibilitychange"));
      },
      [state, ahead] as const
    );
  await turn("hidden", 0);
  await turn("visible", millis);
};

test("an open app starts fresh after 15 minutes, except while reading", async ({
  phone,
}) => {
  const app = await openPersonal(phone);
  await app.keyboard.type("texto de antes");
  await away(app, 14 * MINUTE);
  await drawn(app);
  await expect(bodyOf(app)).toHaveValue("texto de antes");

  await away(app, 15 * MINUTE);
  await expect(bodyOf(app)).toHaveValue("");
  await expect(bodyOf(app)).toBeFocused();

  await openList(app);
  await rows(app).getByRole("link", { name: "texto de antes" }).tap();
  const reading = app.getByRole("article").getByText("texto de antes");
  await expect(reading).toBeVisible();
  await away(app, 60 * MINUTE);
  await drawn(app);
  await expect(reading).toBeVisible();

  // The phone closed it too, and there is no connection to fetch it again.
  await keptOnDevice(app, "texto de antes");
  await keptOnDevice(app, '"kind":"read"', "places");
  await killed(app);
  await phone.setOffline(true);
  const again = await phone.newPage();
  await later(again, 300 * MINUTE);
  await again.goto("/");
  await expect(
    again.getByRole("article").getByText("texto de antes")
  ).toBeVisible();
});

test("+ stays on screen on a small phone with large text", async ({
  openBrowser,
  owner,
}) => {
  // What is left of a 320 px phone above the keyboard.
  const small = await openBrowser(owner, {
    hasTouch: true,
    isMobile: true,
    locale: "pt-BR",
    viewport: { height: 330, width: 320 },
  });
  const app = await openPersonal(small);
  await app.addStyleTag({ content: "html { font-size: 200% }" });
  await expect(plus(app)).toBeInViewport({ ratio: 1 });

  await app
    .getByRole("textbox", { name: "Título opcional" })
    .fill("um título bem comprido que ocupa várias linhas ".repeat(4));
  await bodyOf(app).fill("texto longo ".repeat(300));
  await small.setOffline(true);
  await bodyOf(app).pressSequentially("fim");
  await expect(statusWith(app, "Pendente. Sem conexão")).toBeVisible();

  await expect(plus(app)).toBeInViewport({ ratio: 1 });
  // Text never runs under the button: a tap in its middle reaches it.
  await plus(app).tap();
  await expect(bodyOf(app)).toHaveValue("");
  expect(
    await app.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});
