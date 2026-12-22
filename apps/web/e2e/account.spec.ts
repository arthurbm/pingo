import type { Page } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import { allow, askAtWork, enter, newPerson, seed } from "./people.ts";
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
    headers: { origin: new URL(page.url()).origin },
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
    headers: { origin: new URL(page.url()).origin },
  });
  expect(gone.ok()).toBe(true);

  await expect(
    work.getByRole("heading", {
      name: "O acesso deste computador foi encerrado",
    })
  ).toBeVisible();
  await expect(work.getByText("ata", { exact: true })).toHaveCount(0);
});
