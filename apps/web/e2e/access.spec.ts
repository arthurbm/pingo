import type { Page } from "@playwright/test";
import { expect, PHONE, test } from "./browsers.ts";
import { startNote } from "./computer.ts";
import { onDevice } from "./device.ts";
import { enter, invite, newPerson, pickAccount } from "./people.ts";
import { atRest } from "./sheet.ts";

const computer = { locale: "pt-BR", viewport: { height: 800, width: 1280 } };

const bodyOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const menuItem = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "Pingo, menu" }).click();
  await page.getByRole("menuitem", { name }).click();
};
test("ending a browser's access erases it, even text it never sent", async ({
  openBrowser,
}) => {
  const [first, laptop] = await Promise.all([
    openBrowser(undefined, PHONE),
    openBrowser(undefined, computer),
  ]);
  const [app, other] = [await first.newPage(), await laptop.newPage()];
  await Promise.all([app.goto("/"), other.goto("/")]);
  const email = await newPerson(app);
  await invite(email);
  await enter(app, email);
  await enter(other, email);

  await laptop.setOffline(true);
  await (await startNote(other)).fill("nunca enviada");
  await expect.poll(() => onDevice(other)).toContain("nunca enviada");

  await menuItem(app, "Aparelhos com acesso");
  await expect(app.getByRole("listitem")).toHaveCount(2);
  await expect(app.getByRole("listitem").first()).toContainText(
    "Este aparelho"
  );
  await expect(app.getByRole("listitem").last()).toContainText(
    "Acesso completo"
  );
  await app.getByRole("button", { name: "Encerrar acesso" }).click();
  const sure = app.getByRole("alertdialog", {
    name: "Encerrar o acesso completo",
  });
  await expect(sure).toContainText("ainda não foi enviado");
  // Ending it here is not enough for a device that is in other hands.
  await expect(sure).toContainText("tire também o acesso dele à sua conta");
  await atRest(sure);
  await sure.getByRole("button", { name: "Encerrar acesso" }).click();
  await expect(app.getByRole("listitem")).toHaveCount(1);

  await laptop.setOffline(false);
  await expect(
    other.getByRole("heading", {
      name: "O acesso deste aparelho foi encerrado",
    })
  ).toBeVisible();
  expect(await onDevice(other)).toBe("[]");
  await other.reload();
  await enter(other, email);
});

test("signing out says what it would cost, and the same person gets back in", async ({
  openBrowser,
}) => {
  const browser = await openBrowser(undefined, PHONE);
  const app = await browser.newPage();
  await app.goto("/");
  const email = await newPerson(app);
  await invite(email);
  await enter(app, email);

  await browser.setOffline(true);
  await bodyOf(app).fill("ainda aqui");
  await expect(app.getByText("Pendente. Sem conexão")).toBeVisible();
  await menuItem(app, "Sair");
  const sheet = app.getByRole("alertdialog", { name: "Sair do Pingo?" });
  await expect(sheet).toContainText("1 nota ainda não foi enviada.");
  await atRest(sheet);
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
  await expect(sheet).toContainText("Para voltar, entre com o Google.");
  await expect(sheet).not.toContainText("ainda não foi enviada");
  await atRest(sheet);
  await sheet.getByRole("button", { name: "Sair" }).click();

  // No window of this browser goes on showing the notes.
  await expect(
    otherWindow.getByRole("button", { name: "Entrar com o Google" })
  ).toBeVisible();
  const again = app.getByRole("button", { name: "Entrar com o Google" });
  await expect(again).toBeVisible();
  expect(await onDevice(app)).toBe("[]");
  await again.click();
  await pickAccount(app, email);
  await app.getByRole("link", { name: "Notas" }).click();
  await expect(app.getByText("ainda aqui")).toBeVisible();
});
