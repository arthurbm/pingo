import type { BrowserContext, Page } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import { startNote } from "./computer.ts";
import { asPage, seed } from "./people.ts";

/** Every active note, as the server has it. */
const savedNotes = async (browser: BrowserContext) => {
  const answer = await browser.request.get("/api/export", {
    headers: await asPage(browser.request),
  });
  const { notes } = await answer.json();
  return notes as { id: string; revision: number }[];
};

/**
 * Every screen on the smallest phone, with text twice as large. What a person
 * presses has to stay on screen and have a name.
 */
const SMALL = { ...PHONE, viewport: { height: 640, width: 320 } };

const CONTROLS =
  "a[href], button, input, textarea, [role=menuitem], [role=radio]";

/** Controls without a name, or beyond a side that does not scroll to them. */
const outOfReach = (page: Page) =>
  page.evaluate((controls) => {
    const scrolls = (element: Element): boolean => {
      const parent = element.parentElement;
      return (
        parent !== null &&
        ((["auto", "scroll"].includes(getComputedStyle(parent).overflowX) &&
          parent.scrollWidth > parent.clientWidth + 1) ||
          scrolls(parent))
      );
    };
    return Array.from(document.querySelectorAll<HTMLElement>(controls))
      .filter(
        (control) =>
          control.checkVisibility({ visibilityProperty: true }) &&
          !control.closest("[inert], [aria-hidden=true]")
      )
      .flatMap((control) => {
        const { left, right } = control.getBoundingClientRect();
        const [label] = (control as HTMLInputElement).labels ?? [];
        const name =
          control.getAttribute("aria-label") ??
          (label ?? control).textContent.trim();
        return name === "" ||
          ((left < -1 || right > innerWidth + 1) && !scrolls(control))
          ? [`${name || control.outerHTML} ${left}–${right}`]
          : [];
      });
  }, CONTROLS);

/** The live connection also says that a new device came in. */
const withArrival = (page: Page) =>
  page.routeWebSocket("**/api/live**", (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      const event = JSON.parse(String(message));
      const arrival = {
        arrivedAt: Date.now(),
        browser: { name: "Samsung Internet", system: "Android" },
        id: "someone",
      };
      socket.send(
        event._tag === "Snapshot"
          ? JSON.stringify({ ...event, arrivals: [arrival] })
          : message
      );
    });
  });

test("the way back stays on screen whatever else the editor has to say", async ({
  openBrowser,
  owner,
}) => {
  const phone = await openBrowser(owner, SMALL);
  const collection = crypto.randomUUID();
  await phone.request.put(`/api/collections/${collection}`, {
    data: { color: "blue", icon: "briefcase", name: "Trabalho" },
    headers: await asPage(phone.request),
  });
  const page = await phone.newPage();
  await withArrival(page);
  await page.goto("/");
  const body = await startNote(page);
  await body.fill("base");
  await expect(page.getByText("Salvo", { exact: true })).toBeVisible();

  // Another device changes it first, so both versions stay.
  const [note] = await savedNotes(phone);
  await page.route("**/api/notes/*", (route) => route.abort());
  await body.fill("daqui");
  const other = await phone.request.put(`/api/notes/${note?.id}`, {
    data: {
      baseRevision: note?.revision,
      body: "de lá",
      operationId: crypto.randomUUID(),
      title: "",
    },
    headers: await asPage(phone.request),
  });
  expect(other.ok()).toBe(true);
  await page.unroute("**/api/notes/*");
  await expect(page.getByText("As duas versões foram guardadas")).toBeVisible();
  await expect(page.getByText("Um novo aparelho entrou")).toBeVisible();

  const back = page.getByRole("link", { name: "Voltar às notas" });
  const place = page.getByRole("button", { name: "Destino:" });
  for (const [width, height, size] of [
    [320, 640, 200],
    [412, 839, 200],
    [320, 640, 100],
    [412, 839, 100],
  ] as const) {
    await page.setViewportSize({ height, width });
    await page.evaluate((percent) => {
      document.documentElement.style.fontSize = `${percent}%`;
    }, size);
    for (const action of [back, place]) {
      await expect.soft(action, `${width} px, ${size}%`).toBeInViewport({
        ratio: 1,
      });
    }
    if (size === 200) {
      // Who sees the note is there in full, whatever is beside it.
      const cut = place
        .getByText("Só aparelhos pessoais")
        .evaluate((words) => words.scrollWidth - words.clientWidth);
      expect.soft(await cut, `${width} px`).toBe(0);
    }
  }
});

test("large text on a small phone leaves every action within reach", async ({
  openBrowser,
  owner,
}) => {
  const phone = await openBrowser(owner, SMALL);
  await phone.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.fontSize = "200%";
    });
  });
  const long = "Planejamento da reforma da casa da praia";
  const id = crypto.randomUUID();
  const made = await phone.request.put(`/api/collections/${id}`, {
    data: { color: "blue", icon: "briefcase", name: long },
    headers: await asPage(phone.request),
  });
  expect(made.ok()).toBe(true);
  await seed(phone, ["Otorrinolaringologista".repeat(8), "uma ideia"], {
    collection: id,
  });
  const page = await phone.newPage();
  const fits = () => expect.poll(() => outOfReach(page)).toEqual([]);

  for (const path of [
    "/",
    "/notes",
    "/archive",
    "/trash",
    "/collections",
    "/labels",
    "/browsers",
    "/allow",
    "/export",
    "/nowhere",
    "/sign-in?error=x",
    "/privacy",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
    await fits();
  }

  // What opens over them.
  await page.goto("/collections");
  await page.getByRole("button", { name: `Editar: ${long}` }).tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  await fits();
  await page.goto("/");
  await page.getByRole("button", { name: "Pingo, menu" }).tap();
  await expect(page.getByRole("menu")).toBeVisible();
  await fits();
  await page.getByRole("menuitem", { name: "Ajustes" }).tap();
  await expect(page).toHaveURL("/settings");
  await fits();
  await page.getByRole("button", { name: "Apagar conta" }).tap();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await fits();
  await page.keyboard.press("Escape");
  await page.goto("/notes");
  await page.getByRole("link", { name: "uma ideia" }).tap();
  await expect(page.getByRole("article")).toBeVisible();
  await fits();
  await page.goto("/new");
  await expect(
    page.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();
  await fits();
});
