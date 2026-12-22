import type { Page } from "@playwright/test";
import { devices } from "@playwright/test";
import { expect, PHONE, test } from "../e2e/browsers.ts";
import { away } from "../e2e/device.ts";
import { invite, pickAccount, readPin, seed } from "../e2e/people.ts";
import type { ScreenId } from "./map.ts";
import { PHOTOS } from "./map.ts";

/**
 * Draws the map of the app: `pnpm flow-map`. Ana, who does not exist, goes
 * through every flow in map.ts on three devices, and each screen is
 * photographed on the way. Nothing here is a test of the app.
 */

const ANA = "ana@example.com";
const MINUTE = 60_000;
const SHARP = { deviceScaleFactor: 2 };
const COMPUTER = {
  ...SHARP,
  locale: "pt-BR",
  permissions: ["clipboard-read", "clipboard-write"],
  viewport: { height: 620, width: 960 },
};

// The name that a headless browser gives itself is not one the app knows. Two
// names, so that the list of browsers tells them apart.
const HERS = { ...COMPUTER, userAgent: devices["Desktop Edge"].userAgent };
const AT_WORK = { ...COMPUTER, userAgent: devices["Desktop Chrome"].userAgent };
const NUMBER = /^Número \d\d$/u;

/** Oldest first, as she wrote them. */
const AT_HOME = [
  "Tamanho do filtro: 16 x 25 cm",
  "Ideia de fim de semana: subir a trilha do mirante cedo, levar lanche e voltar antes do calor. Ver se a Lia topa ir junto e se dá para deixar o carro na entrada do parque.",
  "Comprar pilha AA",
  "A frase do podcast: ninguém procrastina por preguiça, e sim para fugir de um sentimento ruim",
  "Livros para a viagem: um de contos e um guia de trilhas curtas",
  "Receita da tia: 3 bananas, 2 ovos, aveia e canela. Forno a 180° por 25 minutos",
  "Presente da Lia: ingressos para o teatro, antes do dia 12",
];
const FOR_WORK = [
  "Sala do time: terceiro andar",
  "Perguntas para a entrevista: como você decide o que fica de fora?",
  "O relatório não abre? Primeiro pergunte o navegador e a versão. Quase sempre é um bloqueador de anúncios. Se não for, peça a tela inteira do erro.",
  "Checklist de lançamento\n\n1. Conferir os textos\n2. Avisar o suporte\n3. Publicar às 10h",
];
const FIRST_NOTE =
  "Ligar para o encanador na quinta e pedir o orçamento da pia da cozinha";
const IN_THE_TUNNEL = "Nome para o projeto novo: Vaga-lume";
const PROMPT =
  "Resuma a reunião de sexta em cinco tópicos. Para cada um, diga quem ficou responsável e o que falta decidir.";

const textOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const button = (page: Page, name: string) => page.getByRole("button", { name });
const saved = (page: Page) =>
  // The editor she just left stays in the page, hidden.
  expect(
    page.getByRole("status").getByText("Salvo", { exact: true })
  ).toBeVisible();

test("draw the map", async ({ openBrowser }) => {
  test.setTimeout(180_000);
  const open = async (options: Parameters<typeof openBrowser>[1]) => {
    const page = await (await openBrowser(undefined, options)).newPage();
    await page.clock.install();
    await page.goto("/");
    return page;
  };
  const photograph = async (page: Page, screen: ScreenId) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      animations: "disabled",
      path: `${PHOTOS}/${screen}.png`,
    });
  };

  // First use, on the phone.
  const phone = await open({ ...PHONE, ...SHARP });
  await invite(ANA);
  await expect(button(phone, "Entrar com o Google")).toBeVisible();
  await photograph(phone, "sign-in");
  await button(phone, "Entrar com o Google").click();
  await pickAccount(phone, ANA);
  await expect(button(phone, "Ativar este navegador")).toBeVisible();
  await photograph(phone, "activate");
  await button(phone, "Ativar este navegador").click();
  const code = await phone.getByLabel("Código de recuperação").innerText();
  await photograph(phone, "recovery-code");
  await button(phone, "Já guardei o código").click();
  await expect(textOf(phone)).toBeFocused();
  await photograph(phone, "editor");

  // Every day.
  await seed(phone.context(), AT_HOME);
  await phone.keyboard.type(FIRST_NOTE);
  await saved(phone);
  await photograph(phone, "saved");
  await button(phone, "Nova nota").click();
  await expect(textOf(phone)).toHaveValue("");
  await phone.context().setOffline(true);
  await phone.keyboard.type(IN_THE_TUNNEL);
  await expect(phone.getByText("Pendente. Sem conexão")).toBeVisible();
  await photograph(phone, "offline");
  await phone.context().setOffline(false);
  await saved(phone);
  await phone.getByRole("link", { exact: true, name: "Notas" }).click();
  await expect(phone.getByRole("listitem")).toHaveCount(AT_HOME.length + 2);
  await photograph(phone, "list");

  // Her own computer asks, and the phone answers.
  const laptop = await open(HERS);
  await button(laptop, "Entrar com o Google").click();
  await pickAccount(laptop, ANA);
  await expect(laptop.getByLabel(NUMBER)).toBeVisible();
  await photograph(laptop, "waiting");
  await button(phone, "Um navegador quer entrar").click();
  await expect(button(phone, "Permitir acesso")).toBeVisible();
  await photograph(phone, "approve-computer");
  await button(phone, "Permitir acesso").click();
  await expect(
    laptop.getByRole("link", { name: "Receita da tia" })
  ).toBeVisible();
  await photograph(laptop, "computer-notes");

  // The computer at work asks, and sees one Collection for eight hours.
  const collection = crypto.randomUUID();
  const made = await phone.request.put(`/api/collections/${collection}`, {
    data: { color: "blue", icon: "briefcase", name: "Trabalho" },
    headers: { origin: test.info().project.use.baseURL ?? "" },
  });
  expect(made.ok()).toBe(true);
  await seed(phone.context(), FOR_WORK, { collection, hold: 0 });
  const work = await open(AT_WORK);
  await button(work, "Este é um computador do trabalho").click();
  await work.getByRole("textbox", { name: "E-mail da sua conta" }).fill(ANA);
  await photograph(work, "work-email");
  const since = Date.now() - 1000;
  await button(work, "Enviar código").click();
  const pin = work.getByRole("textbox", { name: "Código de 6 números" });
  await pin.fill(await readPin(since));
  await photograph(work, "work-pin");
  await button(work, "Continuar").click();
  await expect(work.getByLabel(NUMBER)).toBeVisible();
  await photograph(work, "work-waiting");
  await button(phone, "Um navegador quer entrar").click();
  const request = phone.getByRole("dialog", {
    name: "Acesso só às coleções que você escolher",
  });
  await request.getByRole("button", { name: "Trabalho" }).click();
  await request.getByRole("button", { name: "8 horas" }).click();
  await photograph(phone, "approve-work");
  await request.getByRole("button", { name: "Permitir acesso" }).click();
  await expect(work.getByText("Vê só Trabalho, até ")).toBeVisible();

  // A note goes to work, five seconds after the choice.
  await phone.getByRole("link", { name: "Voltar ao texto" }).click();
  await button(phone, "Nova nota").click();
  await expect(textOf(phone)).toBeFocused();
  await phone.keyboard.type(PROMPT);
  await saved(phone);
  await button(phone, "Destino:").click();
  const places = phone.getByRole("dialog", { name: "Guardar em" });
  await expect(places).toBeVisible();
  await photograph(phone, "destination");
  await places.getByRole("button", { name: "Trabalho" }).click();
  await expect(button(phone, "Desfazer")).toBeVisible();
  await photograph(phone, "hold");
  await expect(
    work.getByRole("link", { name: "Resuma a reunião" })
  ).toBeVisible({ timeout: 15_000 });
  await photograph(work, "work-notes");

  // Coming back to a note that work can see.
  await away(phone, MINUTE);
  await expect(button(phone, "Nota privada")).toBeVisible();
  await photograph(phone, "come-back");
  await button(phone, "Nota privada").click();

  // Found and copied with the keyboard.
  await work.keyboard.press("Control+k");
  await work.keyboard.type("reuniao de");
  await expect(work.getByRole("option", { selected: true })).toBeVisible();
  await photograph(work, "search");
  await work.keyboard.press("Enter");
  await expect(work.getByText("Texto copiado")).toBeVisible();
  await photograph(work, "copied");

  // Access runs out, or ends from the phone.
  await work.clock.fastForward((8 * 60 - 9) * MINUTE);
  await expect(work.getByText("O acesso acaba às ")).toBeVisible();
  await expect(work.getByText("Texto copiado")).toBeHidden();
  await photograph(work, "ending");
  await button(phone, "Pingo, menu").click();
  await phone.getByRole("menuitem", { name: "Navegadores" }).click();
  await phone
    .getByRole("listitem")
    .filter({ hasText: "Trabalho" })
    .getByRole("button", { name: "Encerrar acesso" })
    .click();
  const sure = phone.getByRole("alertdialog");
  await expect(sure).toBeVisible();
  await photograph(phone, "browsers");
  await sure.getByRole("button", { name: "Encerrar acesso" }).click();
  await expect(
    work.getByRole("heading", { name: "O acesso deste navegador" })
  ).toBeVisible();
  await photograph(work, "ended");

  // Everything lost but the code on paper.
  const newLaptop = await open(HERS);
  await button(newLaptop, "Entrar com o Google").click();
  await pickAccount(newLaptop, ANA);
  await button(newLaptop, "Perdi meus outros navegadores").click();
  await newLaptop
    .getByRole("textbox", { name: "Código de recuperação" })
    .fill(code);
  await photograph(newLaptop, "recover");
  await button(newLaptop, "Recuperar acesso").click();
  await expect(
    newLaptop.getByText("O código que você usou não vale mais.")
  ).toBeVisible();
  await photograph(newLaptop, "new-code");
});
