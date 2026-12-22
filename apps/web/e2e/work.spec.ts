import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { devices } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { activate, invite, newPerson, readPin } from "./people.ts";

const { defaultBrowserType: _, ...phoneDevice } = devices["Pixel 7"];
const phone = { ...phoneDevice, locale: "pt-BR" };
const computer = {
  locale: "pt-BR",
  permissions: ["clipboard-read", "clipboard-write"],
  viewport: { height: 800, width: 1280 },
};
const SHARED = "Prompt para a reunião\n\n  com espaços  e emoji 🧡";
const PRIVATE = "ideia privada";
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
  expect(page.getByText("Salvo", { exact: true })).toBeVisible();

/** Everything this page receives from the server from now on. */
const recordTraffic = (page: Page) => {
  const received: string[] = [];
  const reading: Promise<unknown>[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.startsWith("/api/")) {
      reading.push(
        response.text().then(
          (body) => received.push(body),
          () => undefined
        )
      );
    }
  });
  page.on("websocket", (socket) => {
    socket.on("framereceived", ({ payload }) => {
      received.push(String(payload));
    });
  });
  return async () => {
    await Promise.all(reading);
    return received.join("\n");
  };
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

test("a work browser gets in by PIN and approval, and only reads what it may", async ({
  openBrowser,
}) => {
  const app = await (await openBrowser(undefined, phone)).newPage();
  const work = await (await openBrowser(undefined, computer)).newPage();
  const traffic = recordTraffic(work);
  await app.goto(SERVER);
  const email = await newPerson(app);
  await invite(email);
  await activate(app, email);

  // The destination is chosen without losing the place in the text.
  await bodyOf(app).fill(SHARED);
  await bodyOf(app).evaluate((node: HTMLTextAreaElement) =>
    node.setSelectionRange(6, 6)
  );
  await expect(destination(app)).toHaveAccessibleName(PRIVATE_PLACE);
  await destination(app).click();
  await app.keyboard.press("Escape");
  await expect(bodyOf(app)).toBeFocused();
  expect(await caretOf(app)).toEqual([6, 6]);
  await destination(app).click();
  await app.getByRole("button", { name: "Nova coleção" }).click();
  await app.getByRole("textbox", { name: "Nome" }).fill("Trabalho");
  await app.getByRole("button", { name: "Criar" }).click();
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Trabalho. Só aparelhos pessoais"
  );
  await expect(bodyOf(app)).toBeFocused();
  expect(await caretOf(app)).toEqual([6, 6]);
  await saved(app);

  // The next note is private again.
  await app.getByRole("button", { name: "Nova nota" }).click();
  await expect(destination(app)).toHaveAccessibleName(PRIVATE_PLACE);
  await bodyOf(app).fill(PRIVATE);
  await saved(app);

  await work.goto("/");
  await work
    .getByRole("button", { name: "Este é um computador do trabalho" })
    .click();
  await work.getByRole("textbox", { name: "E-mail da sua conta" }).fill(email);
  const since = Date.now() - 1000;
  await work.getByRole("button", { name: "Enviar código" }).click();
  const field = work.getByRole("textbox", { name: "Código de 6 números" });
  await expect(field).toBeFocused();
  const pin = await readPin(since);
  await field.fill(pin === "000000" ? "111111" : "000000");
  await work.getByRole("button", { name: "Continuar" }).click();
  await expect(work.getByText("Este código não funcionou.")).toBeVisible();
  await field.fill(pin);
  await work.getByRole("button", { name: "Continuar" }).click();

  const number = await work.getByLabel(NUMBER).innerText();
  await app.getByRole("button", { name: "Um navegador quer entrar" }).click();
  const sheet = app.getByRole("dialog", { name: "Novo navegador" });
  await expect(sheet).toContainText(number);
  await expect(sheet.getByRole("button", { name: "30 dias" })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  const allow = sheet.getByRole("button", { name: "Permitir acesso" });
  await expect(allow).toBeDisabled();
  await sheet.getByRole("button", { name: "Trabalho" }).click();
  await expect(sheet).toContainText("1 nota de Trabalho e as próximas");
  expect(await traffic()).not.toContain("Trabalho");
  await allow.click();

  await expect(work.getByText("Vê só Trabalho, até ")).toBeVisible();
  const notes = work.getByRole("navigation", { name: "Notas" });
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  await notes.getByRole("link").click();
  await expect(work.getByRole("link", { name: "Editar" })).toHaveCount(0);
  await work
    .getByRole("article")
    .getByRole("button", { name: "Copiar texto" })
    .click();
  await expect(work.getByText("Texto copiado")).toBeVisible();
  expect(await work.evaluate(() => navigator.clipboard.readText())).toBe(
    SHARED
  );

  // Moved out while it is open there, it leaves the screen at once.
  await app.getByRole("link", { name: "Notas" }).click();
  await app.getByRole("link", { name: "Prompt para a reunião" }).click();
  await app.getByRole("link", { name: "Editar" }).click();
  await expect(destination(app)).toHaveAccessibleName(
    "Destino: Trabalho. Visível no trabalho"
  );
  await destination(app).click();
  await app.getByRole("button", { name: "Inbox", exact: false }).last().click();
  await expect(work.getByText("Esta nota não está aqui.")).toBeVisible();
  await expect(notes.getByRole("listitem")).toHaveCount(0);

  await work.reload();
  await expect(work.getByText("Nenhuma nota aqui")).toBeVisible();
  expect(await traffic()).not.toContain(PRIVATE);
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
  await page
    .getByRole("dialog", { name: "Guardar em" })
    .getByRole("button", { name })
    .click();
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
  const app = await (await open(undefined, phone)).newPage();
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
  const sheet = app.getByRole("dialog", { name: "Novo navegador" });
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
  await bodyOf(app).fill("talvez privada");
  await moveTo(app, "Trabalho");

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
    "Destino: Trabalho. Visível no trabalho"
  );
  // The write under way cannot change any more, but nobody may see its text.
  await moveTo(app, "Inbox");
  sent.length = 0;
  await app.context().setOffline(false);
  await expect.poll(() => sent.at(-1)?.collection).toBeNull();
  expect(sent.find(({ collection }) => collection)?.hold).toBe(5000);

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

/** The app leaves the screen and comes back later. */
const away = async (page: Page, millis: number) => {
  const turn = (state: "hidden" | "visible") =>
    page.evaluate((visibility) => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: visibility,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await turn("hidden");
  await page.clock.fastForward(millis);
  await turn("visible");
};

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
  await expect(app.getByText("Salvo", { exact: true })).toBeVisible();

  // The phone closed it.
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

  // The end comes without a connection, and the notes go all the same.
  await work.context().setOffline(true);
  await work.clock.fastForward(10 * MINUTE);
  await expect(work.getByText("As notas saíram desta tela.")).toBeVisible();
  await expect(work.getByText("ata da reunião")).toHaveCount(0);

  // The server still counts from its own clock, and this one was wrong.
  await work.context().setOffline(false);
  await work.clock.fastForward(30_000);
  await expect(reading).toBeVisible();

  await app.getByRole("button", { name: "Pingo, menu" }).click();
  await app.getByRole("menuitem", { name: "Navegadores" }).click();
  await app.getByRole("button", { name: "Encerrar acesso" }).click();
  await app
    .getByRole("alertdialog")
    .getByRole("button", { name: "Encerrar acesso" })
    .click();
  await expect(
    work.getByRole("heading", { name: "O acesso deste navegador" })
  ).toBeVisible();
  await expect(work.getByText("ata da reunião")).toHaveCount(0);
});
