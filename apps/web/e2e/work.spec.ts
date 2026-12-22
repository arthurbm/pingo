import type {
  APIResponse,
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Page,
  Request,
  Response,
} from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import { away } from "./device.ts";
import { activate, invite, newPerson, readPin, seed } from "./people.ts";
import { atRest } from "./sheet.ts";

const computer = {
  locale: "pt-BR",
  permissions: ["clipboard-read", "clipboard-write"],
  viewport: { height: 800, width: 1280 },
};
const FIRST = "Prompt:  resuma\n\n\t#123 @você ";
const REST = "e diga  o que falta 🧡";
const SHARED = FIRST + REST;
/** Also for work, and newer. */
const OTHER = "Combinado com a equipe";
const PRIVATE = ["surpresa ", "do aniversário ", "da Joana"];
/** Longer than a note waits before a work browser first sees it. */
const SHOWN_AT_WORK = { timeout: 15_000 };
const NOTE_WRITE = /\/api\/notes\/(?<id>[\w-]+)$/u;
/** A number of anything, in the answers of the API. */
const COUNTS = /"(?:\w*[cC]ount|hidden|total)":/u;
const MINUTE = 60_000;
const HOLD = "Aparece no trabalho em";
const QUESTION = "Continuar nesta nota de Trabalho?";
const KEPT = [/segredo/u, /para a reunião, e mais/u];
const NUMBER = /^Número \d\d$/u;
const PRIVATE_PLACE = "Destino: Inbox. Só aparelhos pessoais";
/** Google sends a personal browser back here. The work browser never goes. */
const SERVER = `http://localhost:${process.env.PINGO_E2E_PORT ?? "5199"}`;

// One at a time: the emails do not say whose PIN they carry.
test.describe.configure({ mode: "default" });

const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const caretOf = (page: Page) =>
  bodyOf(page).evaluate((node: HTMLTextAreaElement) => [
    node.selectionStart,
    node.selectionEnd,
  ]);
const destination = (page: Page) =>
  page.getByRole("button", { name: "Destino:" });
const saved = (page: Page) =>
  expect(
    page.getByRole("status").getByText("Salvo", { exact: true })
  ).toBeVisible();

/** All that this browser and any server say to each other from now on. */
const recordTraffic = async (context: BrowserContext, page: Page) => {
  /** Addresses, headers and bodies, the app's own files included. */
  const http: { api: boolean; text: string }[] = [];
  const frames: string[] = [];
  const record = async (request: Request, response: APIResponse | Response) => {
    const body = await response.body();
    http.push({
      api: new URL(request.url()).pathname.startsWith("/api/"),
      text: [
        `${request.method()} ${request.url()}`,
        JSON.stringify(request.headers()),
        request.postData(),
        JSON.stringify(await response.headersArray()),
        body.toString(),
      ].join("\n"),
    });
    return body;
  };
  // Every answer passes here whole. Read later, one can be gone with its page.
  await context.route("**/*", async (route) => {
    const request = route.request();
    if (request.resourceType() === "document") {
      // Chrome lets no page that a test answered connect to this machine.
      await route.continue();
      const response = await request.response();
      expect(response).not.toBeNull();
      await record(request, response as Response);
      return;
    }
    const response = await route.fetch({ maxRedirects: 0 });
    await route.fulfill({ body: await record(request, response), response });
  });
  page.on("websocket", (socket) => {
    frames.push(JSON.stringify({ opened: socket.url() }));
    const hear = ({ payload }: { payload: string | Buffer }) => {
      frames.push(String(payload));
    };
    socket.on("framereceived", hear);
    socket.on("framesent", hear);
  });
  const heard = () => [...http.map(({ text }) => text), ...frames];
  return {
    /** The API's part of it. */
    api: () =>
      [
        ...http.filter(({ api }) => api).map(({ text }) => text),
        ...frames,
      ].join("\n"),
    frames,
    mentions: (text: string) => heard().some((part) => part.includes(text)),
  };
};

/** Speaks with the pauses of dictation, in pieces of any length. */
const dictate = async (page: Page, pieces: readonly string[]) => {
  const keyboard = await page.context().newCDPSession(page);
  for (const text of pieces) {
    const end = { selectionEnd: text.length, selectionStart: text.length };
    // biome-ignore lint/performance/noAwaitInLoops: words come one after another.
    await keyboard.send("Input.imeSetComposition", {
      ...end,
      text: text.slice(0, 4),
    });
    await keyboard.send("Input.imeSetComposition", { ...end, text });
    await keyboard.send("Input.insertText", { text });
  }
  await keyboard.detach();
};

/** What the site left on the device. */
const leftOnDevice = (page: Page) =>
  page.evaluate(async () => ({
    caches: await caches.keys(),
    databases: (await indexedDB.databases()).length,
    install: document.querySelector("link[rel=manifest]"),
    local: localStorage.length,
    session: sessionStorage.length,
    workers: (await navigator.serviceWorker.getRegistrations()).length,
  }));

test("the first real test: dictated on the phone, found and copied at work", async ({
  openBrowser,
}) => {
  // Two people's worth of steps, and a wait before a note shows at work.
  test.setTimeout(60_000);
  const phoneContext = await openBrowser(undefined, PHONE);
  const workContext = await openBrowser(undefined, computer);
  const app = await phoneContext.newPage();
  const work = await workContext.newPage();
  const traffic = await recordTraffic(workContext, work);
  /** Every note the phone writes, in order, and where it last put each. */
  const written = new Map<string, string | null>();
  app.on("request", (request) => {
    const id = NOTE_WRITE.exec(request.url())?.groups?.id;
    if (id) {
      // A write that moves nothing says no place.
      const { collection = written.get(id) ?? null } = request.postDataJSON();
      written.set(id, collection);
    }
  });

  await app.goto("/");
  const email = await newPerson(app);
  await invite(email);
  await app.goto(SERVER);
  await activate(app, email);
  // From here on, the app as a phone has it: with its service worker.
  await app.goto("/");
  await app.evaluate(() => navigator.serviceWorker.ready);

  // The destination is chosen in the middle of the text, which goes on.
  await expect(bodyOf(app)).toBeFocused();
  await dictate(app, [FIRST]);
  await expect(destination(app)).toHaveAccessibleName(PRIVATE_PLACE);
  await bodyOf(app).evaluate((node: HTMLTextAreaElement) =>
    node.setSelectionRange(6, 6)
  );
  await destination(app).click();
  await app.keyboard.press("Escape");
  await expect(bodyOf(app)).toBeFocused();
  expect(await caretOf(app)).toEqual([6, 6]);
  await bodyOf(app).press("Control+End");
  await destination(app).click();
  await atRest(app.getByRole("dialog"));
  await app.getByRole("button", { name: "Nova coleção" }).click();
  await app.getByRole("textbox", { name: "Nome" }).fill("Trabalho");
  await app.getByRole("button", { name: "Criar" }).click();
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Trabalho. Só aparelhos pessoais"
  );
  await expect(bodyOf(app)).toBeFocused();
  await dictate(app, [REST]);
  await app
    .getByRole("textbox", { name: "Título opcional" })
    .fill("Reunião de sexta");
  await saved(app);

  // The next note is private again. The signal goes, and so does the app.
  await app.getByRole("button", { name: "Nova nota" }).click();
  await expect(destination(app)).toHaveAccessibleName(PRIVATE_PLACE);
  await phoneContext.setOffline(true);
  await dictate(app, PRIVATE);
  await expect(app.getByText("Pendente")).toBeVisible();
  await app.reload();
  await expect(bodyOf(app)).toHaveValue(PRIVATE.join(""));
  await phoneContext.setOffline(false);
  await saved(app);
  expect(written.size).toBe(2);
  const [sharedId = "", privateId = ""] = written.keys();

  await work.goto("/");
  await work
    .getByRole("button", { name: "Este é um computador do trabalho" })
    .click();
  await work.getByRole("textbox", { name: "E-mail da sua conta" }).fill(email);
  const since = Date.now() - 1000;
  await work.getByRole("button", { name: "Enviar código" }).click();
  const code = work.getByRole("textbox", { name: "Código de 6 números" });
  await expect(code).toBeFocused();
  const pin = await readPin(since);
  await code.fill(pin === "000000" ? "111111" : "000000");
  await work.getByRole("button", { name: "Continuar" }).click();
  await expect(work.getByText("Este código não funcionou.")).toBeVisible();
  await code.fill(pin);
  await work.getByRole("button", { name: "Continuar" }).click();

  const number = await work.getByLabel(NUMBER).innerText();
  await app.getByRole("button", { name: "Um navegador quer entrar" }).click();
  const sheet = app.getByRole("dialog", {
    name: "Acesso só às coleções que você escolher",
  });
  await expect(sheet).toContainText(number);
  await expect(sheet.getByRole("button", { name: "30 dias" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await atRest(sheet);
  const allow = sheet.getByRole("button", { name: "Permitir acesso" });
  await expect(allow).toBeDisabled();
  await sheet.getByRole("button", { name: "Trabalho" }).click();
  await expect(sheet).toContainText("1 nota de Trabalho e as próximas");
  expect(traffic.api()).not.toContain("Trabalho");
  await allow.click();

  await expect(work.getByText("Vê só Trabalho, até ")).toBeVisible();
  const notes = work.getByRole("navigation", { name: "Notas" });
  await expect(notes.getByRole("listitem")).toHaveCount(1, SHOWN_AT_WORK);
  // This one arrives after its own time to be undone.
  await seed(phoneContext, [OTHER], {
    collection: written.get(sharedId),
    hold: 0,
  });
  await expect(notes.getByRole("listitem")).toHaveCount(2);

  // Found by a passage half remembered, copied without touching the mouse.
  const search = work.getByRole("dialog", { name: "Buscar notas" });
  const field = work.getByRole("combobox", { name: "Buscar notas" });
  const results = work.getByRole("option");
  await work.keyboard.press("Control+k");
  await expect(field).toBeFocused();
  await work.keyboard.type("aniversario");
  await expect(search.getByRole("status")).toHaveText("Nada com “aniversario”");
  await expect(
    search.getByText("Este navegador busca só em Trabalho.")
  ).toBeVisible();
  await field.fill("");
  await expect(results).toHaveCount(2);
  await work.keyboard.type("DIGA O QUE");
  await expect(search.getByRole("status")).toHaveText("1 resultado");
  await expect(results.locator("mark")).toHaveText("diga o que");
  await work.keyboard.press("Enter");
  await expect(search).toBeHidden();
  await expect(work.getByText("Texto copiado")).toBeVisible();
  expect(await work.evaluate(() => navigator.clipboard.readText())).toBe(
    SHARED
  );

  // Read there too, but not edited.
  await notes.getByRole("link", { name: "Reunião de sexta" }).click();
  await expect(
    work.getByRole("article").getByRole("heading", { name: "Reunião de sexta" })
  ).toBeVisible();
  await expect(work.getByRole("link", { name: "Editar" })).toHaveCount(0);
  await work.evaluate(() => navigator.clipboard.writeText("de antes"));
  await work
    .getByRole("article")
    .getByRole("button", { name: "Copiar texto" })
    .click();
  await expect
    .poll(() => work.evaluate(() => navigator.clipboard.readText()))
    .toBe(SHARED);

  // Moved out while it is highlighted, it is gone before it can be copied, and
  // the highlight does not pass to a note nobody chose.
  await work.evaluate(() => navigator.clipboard.writeText("de antes"));
  await work.keyboard.press("Control+k");
  await expect(results).toHaveCount(2);
  await work.keyboard.press("ArrowDown");
  await expect(work.getByRole("option", { selected: true })).toContainText(
    "Reunião de sexta"
  );
  await app.getByRole("link", { name: "Notas" }).click();
  await app.getByRole("link", { name: "Reunião de sexta" }).click();
  await app.getByRole("link", { name: "Editar" }).click();
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Trabalho. Visível no trabalho"
  );
  await destination(app).click();
  await atRest(app.getByRole("dialog"));
  await app.getByRole("button", { name: "Inbox", exact: false }).last().click();
  await expect(results).toHaveCount(1);
  await expect(work.getByRole("option", { selected: true })).toHaveCount(0);
  await work.keyboard.press("Enter");
  await expect(search).toBeVisible();
  await work.keyboard.press("Escape");
  await expect(work.getByText("Esta nota não está aqui.")).toBeVisible();
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  expect(await work.evaluate(() => navigator.clipboard.readText())).toBe(
    "de antes"
  );

  await work.reload();
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  // The recording is of the real thing: the shared note is in it.
  for (const shown of [sharedId, "e diga  o que falta"]) {
    expect(traffic.mentions(shown), shown).toBe(true);
  }
  for (const hidden of [privateId, ...PRIVATE.map((piece) => piece.trim())]) {
    expect(traffic.mentions(hidden), hidden).toBe(false);
  }
  // Neither does anything count what is hidden, nor say what was searched.
  expect(traffic.mentions("aniversario")).toBe(false);
  const events = traffic.frames.map((frame) => JSON.parse(frame));
  expect(events.length).toBeGreaterThan(1);
  for (const { notes: listed = [], requests = [] } of events) {
    expect(listed.length).toBeLessThanOrEqual(2);
    expect(requests).toEqual([]);
  }
  expect(traffic.api()).not.toMatch(COUNTS);
  expect(await leftOnDevice(work)).toEqual({
    caches: [],
    databases: 0,
    install: null,
    local: 0,
    session: 0,
    workers: 0,
  });
});

test("text kept by an app without destinations is sent to the inbox", async ({
  phone: context,
}) => {
  const app = await context.newPage();
  await app.goto("/");
  await expect(bodyOf(app)).toBeFocused();
  await app.evaluate(
    (id) =>
      new Promise<void>((resolve) => {
        const owner = localStorage.getItem("pingo-personal-owner");
        const opening = indexedDB.open("pingo");
        opening.addEventListener("success", () => {
          const { result } = opening;
          const change = result.transaction("notes", "readwrite");
          const write = { baseRevision: 0, body: "de antes", title: "" };
          change.objectStore("notes").put({
            id,
            owner,
            page: "a window that closed",
            record: {
              id,
              refused: undefined,
              retrying: false,
              saved: undefined,
              sending: { ...write, operationId: crypto.randomUUID() },
              unconfirmed: {
                ...write,
                body: "de antes, e mais",
                typedAt: 1,
                waitingSince: 1,
              },
            },
          });
          change.addEventListener("complete", () => {
            result.close();
            resolve();
          });
        });
      }),
    crypto.randomUUID()
  );

  await app.reload();

  await app.getByRole("link", { name: "Notas" }).click();
  await app.getByRole("link", { name: "de antes, e mais" }).click();
  await app.getByRole("link", { name: "Editar" }).click();
  await expect(destination(app)).toHaveAccessibleName(PRIVATE_PLACE);
  await saved(app);
});

const undo = (page: Page) => page.getByRole("button", { name: "Desfazer" });
const listed = (page: Page) =>
  page.getByRole("navigation", { name: "Notas" }).getByRole("listitem");
const moveTo = async (page: Page, name: string) => {
  await destination(page).click();
  const sheet = await atRest(page.getByRole("dialog", { name: "Guardar em" }));
  await sheet.getByRole("button", { name }).click();
};

/**
 * A phone and a work browser that may see Trabalho for eight hours, both open.
 * Their clocks can be moved.
 */
const openBoth = async (
  open: (
    owner: undefined,
    options: BrowserContextOptions
  ) => ReturnType<Browser["newContext"]>
) => {
  const app = await (await open(undefined, PHONE)).newPage();
  const work = await (await open(undefined, computer)).newPage();
  await Promise.all([app.clock.install(), work.clock.install()]);
  await app.goto(SERVER);
  const email = await newPerson(app);
  await invite(email);
  await activate(app, email);

  // The screens of this part have a test of their own.
  const headers = { origin: SERVER };
  const made = await app.request.put(
    `${SERVER}/api/collections/${crypto.randomUUID()}`,
    { data: { color: "blue", icon: "briefcase", name: "Trabalho" }, headers }
  );
  expect(made.ok()).toBe(true);
  const since = Date.now() - 1000;
  await work.request.post("/api/auth/email-otp/send-verification-otp", {
    data: { email },
    headers,
  });
  const signedIn = await work.request.post("/api/auth/sign-in/email-otp", {
    data: { email, pin: await readPin(since) },
    headers,
  });
  expect(signedIn.ok()).toBe(true);
  await work.goto("/");
  await app.getByRole("button", { name: "Um navegador quer entrar" }).click();
  const sheet = app.getByRole("dialog", {
    name: "Acesso só às coleções que você escolher",
  });
  await atRest(sheet);
  await sheet.getByRole("button", { name: "Trabalho" }).click();
  await sheet.getByRole("button", { name: "8 horas" }).click();
  await sheet.getByRole("button", { name: "Permitir acesso" }).click();
  await expect(work.getByText("Vê só Trabalho, até ")).toBeVisible();
  return { app, work };
};

test("a destination chosen by mistake can be undone before anyone sees it", async ({
  openBrowser,
}) => {
  const { app, work } = await openBoth(openBrowser);
  const sent: { collection?: string | null; hold?: number }[] = [];
  app.on("request", (request) => {
    if (request.method() === "PUT") {
      sent.push(request.postDataJSON());
    }
  });
  // The time to undo starts with the first words, however late they come.
  await moveTo(app, "Trabalho");
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Trabalho. Vai aparecer no trabalho"
  );
  await app.clock.fastForward(6000);
  await expect(undo(app)).toHaveCount(0);
  await bodyOf(app).fill("talvez privada");

  await expect(app.getByText(HOLD).last()).toBeVisible();
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Trabalho. Ainda só nos aparelhos pessoais"
  );
  await expect.poll(() => sent.at(-1)?.hold).toBeGreaterThan(3000);
  await undo(app).click();
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Inbox. Só aparelhos pessoais"
  );
  await expect(undo(app)).toHaveCount(0);
  await expect.poll(() => sent.at(-1)?.collection).toBeNull();

  // Without a connection, the time passes on the phone.
  await app.context().setOffline(true);
  await moveTo(app, "Trabalho");
  await expect(undo(app)).toBeVisible();
  await app.clock.fastForward(6000);
  await expect(undo(app)).toHaveCount(0);
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Trabalho. Vai aparecer no trabalho"
  );
  // The write under way cannot change any more, but nobody may see its text.
  await moveTo(app, "Inbox");
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Inbox. Pendente. O trabalho ainda pode ver"
  );
  sent.length = 0;
  await app.context().setOffline(false);
  await expect.poll(() => sent.at(-1)?.collection).toBeNull();
  expect(sent.find(({ collection }) => collection)?.hold).toBe(5000);
  await expect(destination(app)).toHaveAccessibleName(PRIVATE_PLACE);

  await app.getByRole("button", { name: "Nova nota" }).click();
  await app.context().setOffline(true);
  await bodyOf(app).fill("do túnel");
  await moveTo(app, "Trabalho");
  // Going on to the next note cancels nothing.
  await app.getByRole("button", { name: "Nova nota" }).click();
  await expect(bodyOf(app)).toHaveValue("");
  await app.clock.fastForward(6000);
  await app.context().setOffline(false);
  await expect(listed(work)).toHaveCount(1);
  await expect(listed(work)).toContainText("do túnel");
});

test("a note visible at work asks before it goes on after an absence", async ({
  openBrowser,
}) => {
  const { app } = await openBoth(openBrowser);
  const question = app.getByRole("alert").filter({ hasText: QUESTION });
  const goOn = app.getByRole("button", { name: "Continuar" });
  await bodyOf(app).fill("para a reunião");
  await away(app, MINUTE);
  await expect(bodyOf(app)).toBeEditable();
  await moveTo(app, "Trabalho");
  await expect(question).toHaveCount(0);
  await app.clock.fastForward(6000);

  await away(app, MINUTE);
  await expect(question).toBeVisible();
  await expect(bodyOf(app)).not.toBeEditable();
  await expect(destination(app)).toHaveCount(0);
  await goOn.click();
  await expect(bodyOf(app)).toBeFocused();
  await app.keyboard.press("Control+End");
  await app.keyboard.type(", e mais");
  await expect(bodyOf(app)).toHaveValue("para a reunião, e mais");

  // The phone closed it, before the last words left.
  await app.reload();
  await expect(question).toBeVisible();
  await expect(bodyOf(app)).not.toBeEditable();
  await app.keyboard.type("segredo");
  await expect(bodyOf(app)).toHaveValue("para a reunião, e mais");
  await app.getByRole("button", { name: "Nota privada" }).click();
  await expect(bodyOf(app)).toBeFocused();
  await expect(bodyOf(app)).toHaveValue("");
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Inbox. Só aparelhos pessoais"
  );
  await app.keyboard.type("segredo");
  await app.getByRole("link", { exact: true, name: "Notas" }).click();
  await expect(listed(app)).toHaveText(KEPT);

  // Choosing to edit it is a choice already, and coming back to that asks too.
  await listed(app).getByRole("link", { name: "para a reunião" }).click();
  await app.getByRole("link", { name: "Editar" }).click();
  await expect(bodyOf(app)).toBeEditable();
  await away(app, MINUTE);
  await expect(question).toBeVisible();
  await away(app, 15 * MINUTE);
  await expect(question).toHaveCount(0);
  await expect(bodyOf(app)).toHaveValue("");
});

test("work access warns, ends on time and ends from the phone", async ({
  openBrowser,
}) => {
  const { app, work } = await openBoth(openBrowser);
  await bodyOf(app).fill("ata da reunião");
  await app.context().setOffline(true);
  await moveTo(app, "Trabalho");
  await app.clock.fastForward(6000);
  await app.context().setOffline(false);
  await expect(listed(work)).toHaveCount(1);
  // With room for the grid, its card tells the owner. Work is told nothing.
  const { height = 0, width = 0 } = app.viewportSize() ?? {};
  await app.setViewportSize({ height: 800, width: 1280 });
  await expect(listed(app)).toContainText("Visível no trabalho");
  await expect(listed(work)).not.toContainText("Visível");
  await app.setViewportSize({ height, width });
  await listed(work).getByRole("link").click();
  const reading = work.getByRole("article").getByText("ata da reunião");
  await expect(reading).toBeVisible();

  await work.clock.fastForward((8 * 60 - 11) * MINUTE);
  await expect(work.getByText("Vê só Trabalho, até ")).toBeVisible();
  await work.clock.fastForward(MINUTE + 11_000);
  await expect(
    work.getByText("Vê só Trabalho. O acesso acaba às ")
  ).toBeVisible();
  await expect(reading).toBeVisible();

  // The end comes without a connection, and the notes go all the same, from the
  // search too.
  await work.context().setOffline(true);
  await work.keyboard.press("Control+k");
  await work.keyboard.type("ata");
  await expect(work.getByRole("option", { selected: true })).toBeVisible();
  await work.clock.fastForward(10 * MINUTE);
  await expect(work.getByRole("option")).toHaveCount(0);
  await expect(work.getByRole("dialog")).toHaveCount(0);
  await expect(work.getByText("As notas saíram desta tela.")).toBeVisible();
  await expect(work.getByText("ata da reunião")).toHaveCount(0);

  // The server still counts from its own clock, and this one was wrong.
  await work.context().setOffline(false);
  await work.clock.fastForward(30_000);
  await expect(reading).toBeVisible();

  await app.getByRole("button", { name: "Pingo, menu" }).click();
  await app.getByRole("menuitem", { name: "Navegadores" }).click();
  await app.getByRole("button", { name: "Encerrar acesso" }).click();
  const sure = app.getByRole("alertdialog", {
    name: "Encerrar o acesso de trabalho",
  });
  await expect(sure).toContainText("Vê só Trabalho, até ");
  await atRest(sure);
  await sure.getByRole("button", { name: "Encerrar acesso" }).click();
  await expect(
    work.getByRole("heading", { name: "O acesso deste navegador" })
  ).toBeVisible();
  await expect(work.getByText("ata da reunião")).toHaveCount(0);
});
