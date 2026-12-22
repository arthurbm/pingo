import type { Page } from "@playwright/test";
import { CHROME, expect, PHONE, test } from "./browsers.ts";
import { askAtWork, enter, invite, newPerson, pickAccount } from "./people.ts";

const computer = {
  locale: "pt-BR",
  userAgent: CHROME,
  viewport: { height: 800, width: 1280 },
};
const NUMBER = /^Número \d\d$/u;
const CODE = /^Código \d{8}$/u;

const numberOn = (work: Page) => work.getByLabel(NUMBER).innerText();
const permit = (page: Page) =>
  page.getByRole("button", { name: "Permitir acesso" });

test("a phone that is not signed in answers the request it scanned", async ({
  openBrowser,
}) => {
  const work = await (await openBrowser(undefined, computer)).newPage();
  await work.goto("/");
  const scanned = await askAtWork(work);
  const number = await numberOn(work);

  // The camera's browser has a login of its own, and this is its first time.
  const camera = await (await openBrowser(undefined, PHONE)).newPage();
  await camera.goto(scanned);
  await expect(
    camera.getByRole("heading", { name: "Entre para liberar o computador" })
  ).toBeVisible();
  const email = await newPerson(camera);
  await invite(email);
  await camera.getByRole("button", { name: "Entrar com o Google" }).click();
  await pickAccount(camera, email);
  await expect(
    camera.getByRole("heading", { name: "Liberar Chrome no Windows?" })
  ).toBeVisible();
  await expect(camera.getByText(number, { exact: true })).toBeVisible();

  // Nobody has a Collection on the first day. Making one shares nothing yet.
  await expect(permit(camera)).toBeDisabled();
  await camera.getByRole("button", { name: "Criar a coleção" }).click();
  const choice = camera.getByRole("button", { exact: true, name: "Trabalho" });
  await expect(choice).toHaveAttribute("aria-pressed", "false");
  await expect(permit(camera)).toBeDisabled();
  await choice.click();
  await expect(
    camera.getByText("Nenhuma nota em Trabalho ainda.")
  ).toBeVisible();
  await permit(camera).click();
  await expect(
    camera.getByRole("heading", { name: "Computador liberado" })
  ).toBeVisible();
  await expect(work.getByText("Vê só Trabalho, até ")).toBeVisible();

  // Whoever photographed the code gets nothing by opening it later.
  const thief = await (await openBrowser(undefined, computer)).newPage();
  await thief.goto(scanned);
  await expect(
    thief.getByRole("heading", { name: "Entre para liberar o computador" })
  ).toBeVisible();
  await camera.goto(scanned);
  await expect(
    camera.getByRole("heading", { name: "Este pedido não vale mais" })
  ).toBeVisible();
});

test("the short code finds the same request, and a refusal is heard", async ({
  openBrowser,
}) => {
  const phone = await (await openBrowser(undefined, PHONE)).newPage();
  await phone.goto("/");
  const email = await newPerson(phone);
  await invite(email);
  await enter(phone, email);
  const work = await (await openBrowser(undefined, computer)).newPage();
  await work.goto("/");
  await askAtWork(work);
  const code = await work.getByLabel(CODE).innerText();
  // It is the same request after a reload, so a code being typed stays good.
  await work.reload();
  await expect(work.getByLabel(CODE)).toHaveText(code);

  await phone.getByRole("button", { name: "Pingo, menu" }).click();
  await phone
    .getByRole("menuitem", { name: "Liberar computador do trabalho" })
    .click();
  const field = phone.getByRole("textbox", { name: "Código do computador" });
  await expect(field).toBeFocused();
  await field.fill(code === "0000 0000" ? "1111 1111" : "0000 0000");
  await phone.getByRole("button", { name: "Continuar" }).click();
  await expect(phone.getByText("Nenhum pedido tem este código.")).toBeVisible();
  await field.fill(code);
  await field.press("Enter");
  await expect(
    phone.getByRole("heading", { name: "Liberar Chrome no Windows?" })
  ).toBeVisible();
  await expect(
    phone.getByText(await numberOn(work), { exact: true })
  ).toBeVisible();
  await phone.getByRole("button", { name: "Recusar" }).click();
  await expect(
    phone.getByRole("heading", { name: "Pedido recusado" })
  ).toBeVisible();

  await expect(
    work.getByRole("heading", { name: "O pedido foi recusado" })
  ).toBeVisible();
  await work.getByRole("button", { name: "Mostrar outro código" }).click();
  await expect(work.getByLabel(CODE)).toBeVisible();
  await expect(work.getByLabel(CODE)).not.toHaveText(code);
});
