import type { BrowserContext, Page, Route } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import { pick } from "./card.ts";
import { backToNotes, inTheApp, startNote } from "./computer.ts";
import { copiedOnDevice, keptOnDevice } from "./device.ts";
import { seed } from "./people.ts";

const WRITES = "**/api/notes/*";
const PENDING = /Pendente/u;
const FROM_ICON = [/^pelo ícone/u];
const IN_ONE_PIECE = [/^uma ideia comprida/u];
const QUICK = [/^quase tudo/u];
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
  await inTheApp(page);
  return page;
};

/** The same, with a new note to write in. */
const openWriting = async (...asked: Parameters<typeof openPersonal>) => {
  const page = await openPersonal(...asked);
  await startNote(page);
  return page;
};

const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const rows = (page: Page) => page.getByRole("listitem");
const saved = (page: Page) =>
  page.getByRole("status").getByText("Salvo", { exact: true });
/** By role, because the editor just left stays in place, hidden. */
const statusWith = (page: Page, text: string) =>
  page.getByRole("status").filter({ hasText: text });
/** From one note to the next, as a phone does it. */
const nextNote = async (page: Page) => {
  await backToNotes(page);
  await startNote(page);
};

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

/**
 * What a phone does when it needs memory: the page hears nothing about it. It
 * sends nothing more either. A page without a connection gets it back for a
 * moment while Chromium closes it, and one more try would reach the server.
 */
const killed = async (page: Page) => {
  await page.evaluate(() => {
    window.fetch = () => new Promise(() => undefined);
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
/**
 * Until the server has these notes. The page says "pending" only after two
 * seconds, so a note that says nothing can still be on its way.
 */
const reached = (browser: BrowserContext, notes: readonly string[]) =>
  expect.poll(() => serverNotes(browser)).toEqual(notes);

test("the offline copy holds no private response and leaves the API alone", async ({
  phone,
}) => {
  const app = await openWriting(phone);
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
    const response = await app.goto(path);
    expect(response?.fromServiceWorker(), path).toBe(false);
  }
  for (const path of ["/", "/notes", "/notes/some-note", "/trash"]) {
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
  expect(manifest).toMatchObject({
    display: "standalone",
    shortcuts: [{ name: "Nova nota", url: "/new" }],
    start_url: "/",
  });
  for (const { sizes, src } of manifest.icons) {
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
    await phone.route(url, answer);
    expect(await installAgain(app), url).toBe("redundant");
    await phone.unroute(url);
    await app.reload();
    await inTheApp(app);
  }
  expect(await installAgain(app)).toBe("activated");
});

test("a new version waits for whoever writes, and then opens by itself", async ({
  phone,
}) => {
  const app = await openWriting(phone);
  await app.evaluate(() => {
    document.documentElement.dataset.before = "";
    // What the browser says once the new service worker took over.
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
  });
  const before = app.locator("html[data-before]");
  await app.keyboard.type("uma ideia comprida");
  // Longer than the grid has to be still.
  await app.waitForTimeout(4500);
  await expect(before).toBeAttached();
  await expect(bodyOf(app)).toBeFocused();

  await backToNotes(app);
  await expect(before).not.toBeAttached({ timeout: 15_000 });
  await expect(rows(app)).toHaveText(IN_ONE_PIECE);
});

test("a browser that stops being personal removes what it kept", async ({
  phone,
}) => {
  const app = await openWriting(phone);
  await app.keyboard.type("já está no servidor");
  await expect(saved(app)).toBeVisible();
  await expect
    .poll(() => leftOnDevice(app))
    .toMatchObject({ rows: [2, 2], workers: 1 });
  await app.evaluate(() =>
    localStorage.setItem("pingo-appearance", '{"theme":"grafite"}')
  );

  await notPersonal(phone);
  await app.reload();

  await expect
    .poll(() => leftOnDevice(app).catch(() => undefined))
    .toEqual({
      caches: [],
      install: null,
      rows: [0, 0],
      storage: [],
      workers: 0,
    });
});

test("captures made offline survive a restart and arrive once", async ({
  desktop,
  phone,
}) => {
  const app = await openWriting(phone);
  await phone.setOffline(true);
  await app.keyboard.type("primeira ideia");
  await nextNote(app);
  await expect(bodyOf(app)).toHaveValue("");
  await app.keyboard.type("segunda ideia");
  await expect(statusWith(app, "Pendente. Sem conexão")).toBeVisible();
  await keptOnDevice(app, "segunda ideia");

  await killed(app);
  const again = await phone.newPage();
  await again.goto("/");

  await expect(bodyOf(again)).toBeFocused();
  await expect(bodyOf(again)).toHaveValue("segunda ideia");
  await backToNotes(again);
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(2);
  await expect(again.getByText("Sem conexão.")).toBeVisible();

  await phone.setOffline(false);
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(0);
  await expect(rows(again)).toHaveCount(2);
  await reached(desktop, ["primeira ideia", "segunda ideia"]);
});

test("a killed app loses at most the last second and sends no duplicate", async ({
  desktop,
  phone,
}) => {
  const app = await openWriting(phone);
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
  const app = await openWriting(phone);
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
  const app = await openWriting(phone);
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
  await expect(theirs.getByText("Suas notas aparecem aqui")).toBeVisible();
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
  await seed(phone, ["já estava aqui"]);
  const before = await openPersonal(phone);
  await copiedOnDevice(before, "já estava aqui");
  await before.close();
  await signInAs(phone, "");

  const app = await phone.newPage();
  await app.goto("/");
  await startNote(app);
  await app.keyboard.type("escrita sem login");
  await expect(statusWith(app, "Pendente. Entre de novo")).toBeVisible();
  await backToNotes(app);
  await expect(app.getByText("Sua entrada expirou.")).toBeVisible();
  // Whoever has the phone now sees nothing but what is written here.
  await expect(app.getByText("já estava aqui")).toHaveCount(0);
  await app.reload();
  await expect(app.getByText("escrita sem login")).toBeVisible();
  await expect(app.getByText("já estava aqui")).toHaveCount(0);
  await expect(app.getByText("guardado neste aparelho")).toBeVisible();
  await expect(rows(app).filter({ hasText: PENDING })).toHaveCount(1);

  await signInAs(phone, owner);
  // Coming back to the app tries again at once.
  await app.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  );
  await expect(rows(app).filter({ hasText: PENDING })).toHaveCount(0);
  await expect(app.getByText("já estava aqui")).toBeVisible();
  await reached(desktop, ["escrita sem login", "já estava aqui"]);
});

test("two windows never send the same pending text twice", async ({
  desktop,
  phone,
}) => {
  const first = await openWriting(phone);
  await phone.setOffline(true);
  await first.keyboard.type("aberta aqui");
  await keptOnDevice(first, "aberta aqui");

  const second = await phone.newPage();
  await second.goto("/");
  await inTheApp(second);
  await first.close();
  await expect(rows(second).filter({ hasText: "aberta aqui" })).toBeVisible();

  await phone.setOffline(false);
  await expect(rows(second).filter({ hasText: PENDING })).toHaveCount(0);
  expect(await serverNotes(desktop)).toEqual(["aberta aqui"]);
});

/** Two windows of the phone, offline, with the same note open in both. */
const twoWindowsOffline = async (phone: BrowserContext, text: string) => {
  const first = await openWriting(phone);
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
  await nextNote(first);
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
  await reached(desktop, ["lista da segunda janela", "outra ideia"]);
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
  await backToNotes(brief);
  await expect(rows(brief)).toHaveCount(2);
  await expect(statusWith(brief, "só nesta janela")).toBeVisible();
  await killed(brief);

  const again = await phone.newPage();
  await again.goto("/notes");
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(2);
  await phone.setOffline(false);
  await expect(rows(again).filter({ hasText: PENDING })).toHaveCount(0);
  await reached(desktop, ["lista dois", "lista um"]);
  await again.close();
  // Nothing is left to be sent once more.
  await (await phone.newPage()).goto("/notes");
  expect(await serverNotes(desktop)).toEqual(["lista dois", "lista um"]);
});

test("text the device refuses to keep can be copied and tried again", async ({
  phone,
}) => {
  await phone.grantPermissions(["clipboard-read", "clipboard-write"]);
  const app = await openWriting(phone);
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
  await expect(
    app.getByRole("link", { name: "Voltar às notas" })
  ).toBeInViewport({ ratio: 1 });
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

test("going back keeps the last keystroke, and an empty note leaves nothing", async ({
  desktop,
  phone,
}) => {
  const app = await openWriting(phone);
  await app.keyboard.type("quase tud");
  // The last letter and the tap reach the page with nothing in between.
  await bodyOf(app).evaluate((node: HTMLTextAreaElement) => {
    node.setRangeText("o", node.value.length, node.value.length, "end");
    node.dispatchEvent(new InputEvent("input", { inputType: "insertText" }));
    node
      .closest("form")
      ?.querySelector<HTMLAnchorElement>("a[data-way-out]")
      ?.click();
  });
  await expect(rows(app)).toHaveText(QUICK);
  await startNote(app);
  await backToNotes(app);
  await startNote(app);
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

/** A word that the keyboard did not finish. */
const unfinished = (text: string) => ({
  selectionEnd: text.length,
  selectionStart: text.length,
  text,
});

test("a word the keyboard delivers after the next note began is never lost", async ({
  desktop,
  openBrowser,
  owner,
  phone,
}) => {
  const tablet = await openBrowser(owner, {
    ...PHONE,
    viewport: { height: 768, width: 1024 },
  });
  const app = await tablet.newPage();
  await app.goto("/");
  await startNote(app);
  const devtools = await tablet.newCDPSession(app);
  /** The bar over the note has **+**, which leaves the cursor in the text. */
  const next = () => app.getByRole("button", { name: "Nova nota" }).tap();
  const composeThenNext = async (text: string) => {
    await devtools.send("Input.imeSetComposition", unfinished(text));
    await next();
    await expect(bodyOf(app)).toHaveValue("");
  };
  const insert = (text: string) => devtools.send("Input.insertText", { text });

  // The same word again: the first note has it, so the second stays empty.
  await app.keyboard.type("um ");
  await composeThenNext("lembrete");
  await insert("lembrete");
  await expect(bodyOf(app)).toHaveValue("");

  // A different word may be new text. It stays where it landed.
  await app.keyboard.type("dois ");
  await composeThenNext("recad");
  await insert("recado");
  await expect(bodyOf(app)).toHaveValue("recado");

  // Text for the old text area is saved in the old note.
  await app.keyboard.type(" três");
  const old = await bodyOf(app).elementHandle();
  await next();
  await expect(bodyOf(app)).toHaveValue("");
  await old?.evaluate((node) => {
    (node as HTMLTextAreaElement).value += " atrasado";
    node.dispatchEvent(new InputEvent("input", { inputType: "insertText" }));
  });

  // A phone goes back with the word still in its keyboard.
  const small = await openWriting(phone);
  await small.keyboard.type("quatro ");
  await (await phone.newCDPSession(small)).send(
    "Input.imeSetComposition",
    unfinished("ditado")
  );
  await backToNotes(small);

  await expect
    .poll(() => serverNotes(desktop))
    .toEqual([
      "dois recad",
      "quatro ditado",
      "recado três atrasado",
      "um lembrete",
    ]);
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
  const app = await openWriting(phone);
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
  await expect(rows(late)).toHaveCount(1);
  await expect(bodyOf(late)).toHaveCount(0);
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

test("an open app goes back to the grid after 15 minutes, except while reading", async ({
  phone,
}) => {
  const app = await openWriting(phone);
  await app.keyboard.type("texto de antes");
  await away(app, 14 * MINUTE);
  await drawn(app);
  await expect(bodyOf(app)).toHaveValue("texto de antes");

  await away(app, 15 * MINUTE);
  await expect(bodyOf(app)).toHaveCount(0);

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

test("the notes of the last time are there at once, also without a connection", async ({
  phone,
}) => {
  await seed(phone, ["código do portão: 1234", "lista de compras"]);
  const app = await openPersonal(phone);
  await copiedOnDevice(app, "código do portão");
  await killed(app);

  await phone.setOffline(true);
  const again = await phone.newPage();
  await again.goto("/");
  await expect(rows(again)).toHaveCount(2);
  await rows(again).getByRole("link", { name: "código do portão" }).tap();
  await expect(again.getByRole("article")).toContainText("1234");
  await backToNotes(again);

  // What goes away on another device leaves here with the first answer.
  await phone.setOffline(false);
  const other = await phone.newPage();
  await other.goto("/");
  await pick(other, "lista de compras", "Mover para a Lixeira");
  await expect(rows(again)).toHaveCount(1);
});

test("the icon of the app starts a note, with the grid under it", async ({
  phone,
}) => {
  const app = await openPersonal(phone);
  await phone.setOffline(true);
  await app.goto("/new");
  await expect(bodyOf(app)).toBeFocused();
  await app.keyboard.type("pelo ícone");
  await app.goBack();
  await expect(rows(app)).toHaveText(FROM_ICON);
});
