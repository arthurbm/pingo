import type { Page } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import {
  allow,
  askAtWork,
  asPage,
  enter,
  newPerson,
  pickAccount,
  seed,
} from "./people.ts";
import { atRest } from "./sheet.ts";

const computer = { locale: "pt-BR", viewport: { height: 800, width: 1280 } };

/** How many notes this browser keeps on the device. */
const keptIn = (page: Page) =>
  page.evaluate(async () => {
    const [first] = await indexedDB.databases();
    if (!first?.name) {
      return 0;
    }
    const opening = indexedDB.open(first.name);
    await new Promise((resolve) => {
      opening.onsuccess = resolve;
    });
    const counting = opening.result
      .transaction("notes")
      .objectStore("notes")
      .count();
    await new Promise((resolve) => {
      counting.onsuccess = resolve;
    });
    opening.result.close();
    return counting.result;
  });

test("a person deletes the account and every open browser lets go of it", async ({
  openBrowser,
}) => {
  const phone = await openBrowser(undefined, PHONE);
  const page = await phone.newPage();
  await page.goto("/");
  const email = await newPerson(page);
  await enter(page, email);
  const other = await phone.newPage();
  await other.goto("/");
  await seed(phone, ["segredo antigo"]);
  const laptop = await (await openBrowser(undefined, computer)).newPage();
  await laptop.goto("/");
  await enter(laptop, email);
  await expect(
    laptop.getByRole("link", { name: "segredo antigo" })
  ).toBeVisible();

  // Text that does not get out is counted before anyone confirms.
  await page.route("**/api/notes/**", (route) => route.abort());
  await page.keyboard.type("nunca enviada");
  await page.getByRole("button", { name: "Pingo, menu" }).click();
  await page.getByRole("menuitem", { name: "Apagar conta" }).click();
  const sheet = page.getByRole("alertdialog", { name: "Apagar sua conta?" });
  await atRest(sheet);
  await expect(sheet).toContainText("1 nota ainda não foi enviada");
  const confirm = sheet.getByRole("button", { name: "Apagar conta" });
  await expect(confirm).toBeDisabled();
  await sheet.getByRole("checkbox", { name: "Quero apagar tudo" }).click();
  await confirm.click();

  for (const open of [page, other, laptop]) {
    // biome-ignore lint/performance/noAwaitInLoops: one browser after another.
    await expect(
      open.getByRole("heading", { name: "Sua conta foi apagada" })
    ).toBeVisible();
    await expect(open.getByText("segredo antigo")).toHaveCount(0);
    expect(await keptIn(open)).toBe(0);
  }

  // The same Google account is a new person, on every device.
  await page.unroute("**/api/notes/**");
  await enter(page, email);
  await enter(laptop, email);
  await expect(laptop.getByText("Suas notas aparecem aqui")).toBeVisible();
});

test("a work computer hears that the account it saw is gone", async ({
  openBrowser,
}) => {
  const phone = await openBrowser(undefined, PHONE);
  const page = await phone.newPage();
  await page.goto("/");
  await enter(page, await newPerson(page));
  const collection = crypto.randomUUID();
  await phone.request.put(`/api/collections/${collection}`, {
    data: { color: "blue", icon: "briefcase", name: "Trabalho" },
    headers: await asPage(phone.request),
  });
  await seed(phone, ["ata"], { collection, hold: 0 });
  const work = await (await openBrowser(undefined, computer)).newPage();
  await work.goto("/");
  await allow(page, await askAtWork(work), {
    collections: ["Trabalho"],
    hours: "8 horas",
  });
  await expect(work.getByRole("link", { name: "ata" })).toBeVisible();

  const gone = await phone.request.delete("/api/account", {
    headers: await asPage(phone.request),
  });
  expect(gone.ok()).toBe(true);

  await expect(
    work.getByRole("heading", {
      name: "O acesso deste computador foi encerrado",
    })
  ).toBeVisible();
  await expect(work.getByText("ata", { exact: true })).toHaveCount(0);
});

test("a page left open does nothing to whoever signed in after it", async ({
  openBrowser,
}) => {
  const tablet = await openBrowser(undefined, PHONE);
  const ana = await tablet.newPage();
  await ana.goto("/");
  await enter(ana, await newPerson(ana));
  await ana.route("**/api/notes/**", (route) => route.abort());
  await ana.keyboard.type("da Ana");
  // Her login ends, and somebody else signs in from another window.
  await tablet.clearCookies();
  const bruno = await tablet.newPage();
  await bruno.goto("/sign-in");
  // Before Google lists the accounts, or his may be missing there.
  const email = await newPerson(bruno);
  // The browser remembers her, so his window opens as hers until it hears who
  // signed in. Only then does it let him in, and the editor is his.
  const letIn = bruno.waitForResponse("**/api/browser/entry");
  await bruno.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(bruno, email);
  expect((await letIn).ok()).toBe(true);
  await expect(
    bruno.getByRole("textbox", { name: "Texto da nota" })
  ).toBeFocused();
  await seed(tablet, ["do Bruno"]);

  const menu = ana.getByRole("button", { name: "Pingo, menu" });
  await menu.click();
  await ana.getByRole("menuitem", { name: "Apagar conta" }).click();
  const sheet = ana.getByRole("alertdialog", { name: "Apagar sua conta?" });
  await atRest(sheet);
  await sheet.getByRole("checkbox", { name: "Quero apagar tudo" }).click();
  await sheet.getByRole("button", { name: "Apagar conta" }).click();
  await expect(sheet.getByRole("alert")).toHaveText(
    "Nada foi apagado. Entre de novo com a conta destas notas e tente outra vez."
  );
  await sheet.getByRole("button", { name: "Cancelar" }).click();

  // Signing out from there leaves her page, and him where he is.
  await menu.click();
  await ana.getByRole("menuitem", { name: "Sair" }).click();
  const leaving = ana.getByRole("alertdialog", { name: "Sair do Pingo?" });
  await atRest(leaving);
  await leaving.getByRole("button", { name: "Sair" }).click();
  for (const page of [ana, bruno]) {
    // biome-ignore lint/performance/noAwaitInLoops: one window after another.
    await page.getByRole("link", { exact: true, name: "Notas" }).click();
    await expect(page.getByRole("link", { name: "do Bruno" })).toBeVisible();
    await expect(page.getByText("da Ana")).toHaveCount(0);
  }
  // Hers waits on the device for her alone.
  expect(await keptIn(ana)).toBeGreaterThan(0);
});
