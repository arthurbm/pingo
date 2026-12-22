import type { Page } from "@playwright/test";
import { devices } from "@playwright/test";
import { expect, test } from "./browsers.ts";
import { activate, invite, letIn, newPerson, pickAccount } from "./people.ts";

const { defaultBrowserType: _, ...phoneDevice } = devices["Pixel 7"];
const phone = { ...phoneDevice, locale: "pt-BR" };
const computer = { locale: "pt-BR", viewport: { height: 800, width: 1280 } };

const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const menuItem = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "Pingo, menu" }).click();
  await page.getByRole("menuitem", { name }).click();
};
/** Everything the device holds, as text. */
const onDevice = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const opening = indexedDB.open("pingo");
        opening.addEventListener("success", () => {
          const { result } = opening;
          const reading = result
            .transaction("notes")
            .objectStore("notes")
            .getAll();
          reading.addEventListener("success", () => {
            result.close();
            resolve(JSON.stringify(reading.result));
          });
        });
      })
  );

test("ending a browser's access erases it, even text it never sent", async ({
  openBrowser,
}) => {
  const [first, laptop] = await Promise.all([
    openBrowser(undefined, phone),
    openBrowser(undefined, computer),
  ]);
  const [app, other] = [await first.newPage(), await laptop.newPage()];
  await Promise.all([app.goto("/"), other.goto("/")]);
  const email = await newPerson(app);
  await invite(email);
  await activate(app, email);
  await letIn(app, other, email);

  await laptop.setOffline(true);
  await bodyOf(other).fill("nunca enviada");
  await expect.poll(() => onDevice(other)).toContain("nunca enviada");

  await menuItem(app, "Navegadores");
  await expect(app.getByRole("listitem")).toHaveCount(2);
  await expect(app.getByRole("listitem").first()).toContainText(
    "Este navegador"
  );
  await expect(app.getByRole("listitem").last()).toContainText(
    "Acesso completo"
  );
  await app.getByRole("button", { name: "Encerrar acesso" }).click();
  const sure = app.getByRole("alertdialog");
  await expect(sure).toContainText("ainda não foi enviado");
  await sure.getByRole("button", { name: "Encerrar acesso" }).click();
  await expect(app.getByRole("listitem")).toHaveCount(1);

  await laptop.setOffline(false);
  await expect(
    other.getByRole("heading", {
      name: "O acesso deste navegador foi encerrado",
    })
  ).toBeVisible();
  expect(await onDevice(other)).toBe("[]");
  await expect(
    other.getByRole("button", { name: "Pedir de novo" })
  ).toBeVisible();
});

test("the recovery code brings the notes to a new browser and ends the old one", async ({
  openBrowser,
}) => {
  const lost = await (await openBrowser(undefined, computer)).newPage();
  await lost.goto("/");
  const email = await newPerson(lost);
  await invite(email);
  const code = await activate(lost, email);
  await bodyOf(lost).fill("guardada antes");
  await expect(lost.getByText("Salvo", { exact: true })).toBeVisible();

  const app = await (await openBrowser(undefined, phone)).newPage();
  await app.goto("/");
  await app.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(app, email);
  await app
    .getByRole("button", { name: "Perdi meus outros navegadores" })
    .click();
  const field = app.getByRole("textbox", { name: "Código de recuperação" });
  await field.fill("AAAAA-AAAAA-AAAAA-AAAAA-AAAAA");
  await app.getByRole("button", { name: "Recuperar acesso" }).click();
  await expect(
    app.getByText("Este não é o seu código atual. Confira e tente de novo.")
  ).toBeVisible();
  // As someone would type it back from paper.
  await field.fill(code.toLowerCase().replaceAll("-", " "));
  await app.getByRole("button", { name: "Recuperar acesso" }).click();

  await expect(
    app.getByText("O código que você usou não vale mais.")
  ).toBeVisible();
  expect(await app.getByLabel("Código de recuperação").innerText()).not.toBe(
    code
  );
  await expect(
    lost.getByRole("heading", {
      name: "O acesso deste navegador foi encerrado",
    })
  ).toBeVisible();
  await app.getByRole("button", { name: "Já guardei o código" }).click();
  await app.getByRole("link", { name: "Notas" }).click();
  await expect(app.getByText("guardada antes")).toBeVisible();
});

test("signing out says what it would cost, and the same person gets back in", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, phone);
  const app = await browser.newPage();
  await app.goto("/");
  const email = await newPerson(app);
  await invite(email);
  await activate(app, email);

  await browser.setOffline(true);
  await bodyOf(app).fill("ainda aqui");
  await expect(app.getByText("Pendente. Sem conexão")).toBeVisible();
  await menuItem(app, "Sair");
  const sheet = app.getByRole("alertdialog", { name: "Sair do Pingo?" });
  await expect(sheet).toContainText("1 nota ainda não foi enviada.");
  await expect(sheet).toContainText("Não deu para conferir");
  await sheet.getByRole("button", { name: "Sair" }).click();
  await expect(sheet).toContainText("Não deu certo.");
  await sheet.getByRole("button", { name: "Ficar" }).click();
  await expect(sheet).toBeHidden();

  await browser.setOffline(false);
  await expect(app.getByText("Salvo", { exact: true })).toBeVisible();
  const otherWindow = await browser.newPage();
  await otherWindow.goto("/");
  await expect(bodyOf(otherWindow)).toBeVisible();
  await menuItem(app, "Sair");
  await expect(sheet).toContainText("Este é seu único navegador com acesso.");
  await expect(sheet).not.toContainText("ainda não foi enviada");
  await sheet.getByRole("button", { name: "Sair" }).click();

  // No window of this browser goes on showing the notes.
  await expect(
    otherWindow.getByRole("button", { name: "Entrar com o Google" })
  ).toBeVisible();
  await app.getByRole("button", { name: "Entrar com o Google" }).click();
  expect(await onDevice(app)).toBe("[]");
  await pickAccount(app, email);
  await app.getByRole("link", { name: "Notas" }).click();
  await expect(app.getByText("ainda aqui")).toBeVisible();
});
