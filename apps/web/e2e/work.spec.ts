import type { Page } from "@playwright/test";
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
const NUMBER = /^Número \d\d$/u;
const PRIVATE_PLACE = "Destino: Inbox. Só aparelhos pessoais";
/** Google sends a personal browser back here. The work browser never goes. */
const SERVER = `http://localhost:${process.env.PINGO_E2E_PORT ?? "5199"}`;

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
