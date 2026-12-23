import type { Browser, Page } from "@playwright/test";
import { devices } from "@playwright/test";
import { CHROME, expect, PHONE, test } from "../e2e/browsers.ts";
import { rowOf } from "../e2e/card.ts";
import { away } from "../e2e/device.ts";
import { asPage, pickAccount, seed } from "../e2e/people.ts";
import { atRest } from "../e2e/sheet.ts";
import { baseURL as siteURL } from "../playwright.flow-map.config.ts";
import type { SceneId, ScreenId } from "./map.ts";
import { PHOTOS, photosOf, scenes } from "./map.ts";

/**
 * Draws the map: `pnpm flow-map`. Ana, who does not exist, goes through every
 * flow of the app in map.ts on three devices, and each screen is photographed
 * on the way, in both themes where it has two. At the same time somebody else
 * reads the landing page. Nothing here is a test of the app.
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
const AT_WORK = { ...COMPUTER, userAgent: CHROME };
const CODE = /^Código \d{8}$/u;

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

const ANSWER =
  "Resposta para o fornecedor: podemos receber na terça, de manhã.";

const textOf = (page: Page) =>
  page.getByRole("textbox", { name: "Texto da nota" });
const button = (page: Page, name: string) => page.getByRole("button", { name });
const saved = (page: Page) =>
  // The editor she just left stays in the page, hidden.
  expect(
    page.getByRole("status").getByText("Salvo", { exact: true })
  ).toBeVisible();

type Theme = ReturnType<typeof photosOf>[number]["theme"];
/** Changes the theme as another window of the same browser would: at once. */
const wear = async (page: Page, theme: Theme) => {
  await page.evaluate((chosen) => {
    const key = "pingo-appearance";
    localStorage.setItem(key, JSON.stringify({ theme: chosen }));
    dispatchEvent(new StorageEvent("storage", { key }));
  }, theme);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
};
/** Or in the open sheet, which marks what was picked. */
const pick = async (page: Page, theme: Theme) => {
  await page
    .getByRole("radio", { name: theme === "mel" ? "Mel" : "Grafite" })
    .click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
};

const photograph = async (page: Page, screen: ScreenId, change = wear) => {
  await page.evaluate(() => document.fonts.ready);
  const photos = photosOf(screen);
  for (const { name, theme } of photos) {
    // biome-ignore-start lint/performance/noAwaitInLoops: one theme, then the other.
    if (theme !== "mel") {
      await change(page, theme);
    }
    await page.screenshot({
      animations: "disabled",
      path: `${PHOTOS}/${name}.png`,
    });
    // biome-ignore-end lint/performance/noAwaitInLoops: one theme, then the other.
  }
  if (photos.length > 1) {
    await change(page, "mel");
  }
};

/** Each scene of the landing page, finished, from where its word begins. */
for (const [row, options] of Object.entries({
  site: {
    // As large as the others in the end, with the layout of a computer.
    deviceScaleFactor: 1.5,
    locale: "pt-BR",
    viewport: { height: 827, width: 1280 },
  },
  "site-phone": { ...PHONE, ...SHARP },
}) as ["site" | "site-phone", Parameters<Browser["newContext"]>[0]][]) {
  test(`photograph ${row}`, async ({ browser }) => {
    // Whoever asks for less motion gets every scene as it ends.
    const context = await browser.newContext({
      ...options,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(`${siteURL}/pt/`);
    await expect(
      page.locator("[data-main-button]", { hasText: "Abrir o Pingo" })
    ).toHaveCount(2);
    for (const id of Object.keys(scenes) as SceneId[]) {
      const scene = page.locator(`[data-scene="${id}"]`);
      // biome-ignore-start lint/performance/noAwaitInLoops: one scene, then the next.
      await scene.evaluate(async (node) => {
        const start = node.querySelector(".poster") ?? node;
        start.scrollIntoView({ behavior: "instant" });
        if (node.matches('[data-scene="insist"]')) {
          // Past the feet of the word before, which hang over it.
          scrollBy({ behavior: "instant", top: innerHeight * 0.03 });
        }
        await Promise.allSettled(
          document.getAnimations().map(({ finished }) => finished)
        );
      });
      const pingo = scene.locator("[data-pingo]").filter({ visible: true });
      await expect(pingo).toHaveCount(1);
      await photograph(page, `${row}-${id}`);
      // biome-ignore-end lint/performance/noAwaitInLoops: one scene, then the next.
    }
    await context.close();
  });
}

test("photograph the app", async ({ openBrowser }) => {
  test.setTimeout(180_000);
  const open = async (options: Parameters<typeof openBrowser>[1]) => {
    const page = await (await openBrowser(undefined, options)).newPage();
    await page.clock.install();
    await page.goto("/");
    return page;
  };

  // First use, on the phone.
  const phone = await open({ ...PHONE, ...SHARP });
  await expect(button(phone, "Entrar com o Google")).toBeVisible();
  await photograph(phone, "start");
  await button(phone, "Entrar com o Google").click();
  await pickAccount(phone, ANA);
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

  // Her own computer needs only Google, and the phone hears of it.
  const laptop = await open(HERS);
  await expect(button(laptop, "Entrar com o Google")).toBeVisible();
  await photograph(laptop, "start-computer");
  await button(laptop, "Entrar com o Google").click();
  await pickAccount(laptop, ANA);
  await expect(
    laptop.getByRole("link", { name: "Receita da tia" })
  ).toBeVisible();
  await photograph(laptop, "computer-notes");
  await button(phone, "Um novo aparelho entrou").click();
  await atRest(phone.getByRole("dialog"));
  await photograph(phone, "arrival");
  await button(phone, "Sim, é meu").click();

  // The computer at work asks, and sees one Collection for eight hours.
  const collection = crypto.randomUUID();
  const made = await phone.request.put(`/api/collections/${collection}`, {
    data: { color: "blue", icon: "briefcase", name: "Trabalho" },
    headers: await asPage(phone.request),
  });
  expect(made.ok()).toBe(true);
  await seed(phone.context(), FOR_WORK, { collection, hold: 0 });
  const work = await open(AT_WORK);
  const choice = work.getByRole("link", { name: "Mostrar o QR code" });
  await expect(choice).toBeVisible();
  await photograph(work, "start-work");
  await choice.click();
  const code = work.getByLabel(CODE);
  await expect(code).toBeVisible();
  await photograph(work, "work-qr");
  await phone.getByRole("link", { name: "Voltar ao texto" }).click();
  await button(phone, "Pingo, menu").click();
  await phone
    .getByRole("menuitem", { name: "Liberar computador do trabalho" })
    .click();
  await phone
    .getByRole("textbox", { name: "Código do computador" })
    .fill(await code.innerText());
  await photograph(phone, "type-code");
  await button(phone, "Continuar").click();
  await phone.getByRole("button", { exact: true, name: "Trabalho" }).click();
  await button(phone, "8 horas").click();
  await photograph(phone, "approve-work");
  await button(phone, "Permitir acesso").click();
  await expect(work.getByText("Vê só Trabalho, até ")).toBeVisible();

  // A note goes to work, five seconds after the choice.
  await phone.getByRole("link", { name: "Voltar às notas" }).click();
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

  // Something written there, for the phone to have.
  await button(work, "Nova nota").click();
  await expect(textOf(work)).toBeFocused();
  await work.keyboard.type(ANSWER);
  await saved(work);
  await photograph(work, "work-write");
  await work.getByRole("link", { name: "Concluir" }).click();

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
  await phone.getByRole("menuitem", { name: "Aparelhos com acesso" }).click();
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
    work.getByRole("heading", { name: "O acesso deste computador" })
  ).toBeVisible();
  await photograph(work, "ended");

  // On her computer she reads, and looks at one Collection alone.
  const recipe = "Receita da tia";
  await laptop.getByRole("link", { name: recipe }).click();
  await expect(laptop.getByRole("article")).toBeVisible();
  await photograph(laptop, "computer-read");
  await laptop.keyboard.press("Escape");
  await laptop
    .getByRole("group", { name: "Mostrar só" })
    .getByRole("button", { name: "Trabalho" })
    .click();
  await expect(button(laptop, "Mostrar tudo")).toBeVisible();
  await laptop.mouse.move(0, 0);
  await photograph(laptop, "computer-focus");

  // What a note can do on the phone, and the way back from a mistake.
  const menuOf = async (note: string) => {
    await phone.goto("/notes");
    await rowOf(phone, note)
      .getByRole("button", { name: "Mais ações" })
      .click();
    await expect(phone.getByRole("menu")).toBeVisible();
  };
  await menuOf(recipe);
  await photograph(phone, "note-menu");
  await phone.getByRole("menuitem", { name: "Etiquetas" }).click();
  const labels = phone.getByRole("dialog", { name: "Etiquetas" });
  for (const label of ["cozinha", "família"]) {
    // biome-ignore lint/performance/noAwaitInLoops: one label after another.
    await labels.getByRole("textbox").fill(label);
    await labels.getByRole("button", { name: `Criar “${label}”` }).click();
  }
  await labels.getByRole("textbox").fill("");
  await photograph(phone, "label-picker");
  await menuOf("Comprar pilha AA");
  await phone.getByRole("menuitem", { name: "Mover para a Lixeira" }).click();
  await expect(button(phone, "Desfazer")).toBeVisible();
  await photograph(phone, "undo");
  await menuOf("Tamanho do filtro");
  await phone.getByRole("menuitem", { name: "Arquivar" }).click();
  await expect(rowOf(phone, "Tamanho do filtro")).toBeHidden();

  // Pingo's own menu, and what is in it.
  for (const [name, color, symbol] of [
    ["Ideias", "green", "bulb"],
    ["Leituras", "olive", "book"],
  ] as const) {
    // biome-ignore lint/performance/noAwaitInLoops: they keep this order.
    await phone.request.put(`/api/collections/${crypto.randomUUID()}`, {
      data: { color, icon: symbol, name },
      headers: await asPage(phone.request),
    });
  }
  await phone.goto("/collections");
  await button(phone, "Favorita: Trabalho").click();
  await expect(button(phone, "Favorita: Trabalho")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await photograph(phone, "collections");
  await phone.goto("/trash");
  await expect(button(phone, "Restaurar: Comprar pilha AA")).toBeVisible();
  await photograph(phone, "trash");
  await phone.goto("/labels");
  await expect(button(phone, "Editar: cozinha")).toBeVisible();
  await photograph(phone, "labels");
  await phone.goto("/archive");
  await expect(
    button(phone, "Tirar do arquivo: Tamanho do filtro")
  ).toBeVisible();
  await photograph(phone, "archive");
  await phone.goto("/export");
  await expect(button(phone, "Baixar")).toBeVisible();
  await photograph(phone, "export");
  await phone.goto("/");
  await button(phone, "Pingo, menu").click();
  await expect(phone.getByRole("menu")).toBeVisible();
  await photograph(phone, "menu");
  await phone.getByRole("menuitem", { name: "Aparência" }).click();
  await atRest(phone.getByRole("dialog", { name: "Aparência" }));
  await photograph(phone, "appearance", pick);

  // The same on her computer, in panels over her notes.
  await button(laptop, "Mostrar tudo").click();
  await laptop.keyboard.press("Control+k");
  await laptop.keyboard.type("filtro");
  await expect(laptop.getByRole("option", { selected: true })).toBeVisible();
  await photograph(laptop, "computer-search");
  await laptop.keyboard.press("Escape");
  await button(laptop, "Pingo, menu").click();
  await expect(laptop.getByRole("menu")).toBeVisible();
  await photograph(laptop, "computer-menu");
  await laptop.getByRole("menuitem", { name: "Aparência" }).click();
  await atRest(laptop.getByRole("dialog", { name: "Aparência" }));
  await photograph(laptop, "computer-appearance", pick);
  await laptop.keyboard.press("Escape");
  for (const [screen, item, there] of [
    ["computer-collections", "Coleções", "Favorita: Trabalho"],
    ["computer-labels", "Etiquetas", "Editar: cozinha"],
    ["computer-archive", "Arquivo", "Tirar do arquivo: Tamanho do filtro"],
    ["computer-trash", "Lixeira", "Restaurar: Comprar pilha AA"],
  ] as const) {
    // biome-ignore-start lint/performance/noAwaitInLoops: one panel, then the next.
    await button(laptop, "Pingo, menu").click();
    await laptop.getByRole("menuitem", { exact: true, name: item }).click();
    await expect(button(laptop, there)).toBeVisible();
    await laptop.mouse.move(0, 0);
    await photograph(laptop, screen);
    await laptop.keyboard.press("Escape");
    await expect(button(laptop, there)).toBeHidden();
    // biome-ignore-end lint/performance/noAwaitInLoops: one panel, then the next.
  }

  // The same note changed on both of her devices.
  const shared = crypto.randomUUID();
  const change = async (baseRevision: number, body: string) => {
    const saves = await laptop.request.put(`/api/notes/${shared}`, {
      data: {
        baseRevision,
        body,
        operationId: crypto.randomUUID(),
        title: "",
      },
      headers: await asPage(laptop.request),
    });
    expect(saves.ok()).toBe(true);
  };
  await change(0, "Lista da viagem: barraca, lanterna");
  await phone.goto(`/notes/${shared}/edit`);
  await expect(textOf(phone)).toHaveValue("Lista da viagem: barraca, lanterna");
  await textOf(phone).focus();
  await phone.route("**/api/notes/*", (route) => route.abort());
  await phone.keyboard.press("Control+End");
  await phone.keyboard.type(" e casaco");
  await change(1, "Lista da viagem: barraca, lanterna e protetor solar");
  await phone.unroute("**/api/notes/*");
  await expect(phone.getByText("As duas versões foram guardadas")).toBeVisible({
    timeout: 20_000,
  });
  await photograph(phone, "both-versions");
  await button(phone, "Entendi").click();
  await phone.goto("/browsers");

  // She leaves for good.
  await phone.getByRole("link", { name: "Voltar ao texto" }).click();
  await button(phone, "Pingo, menu").click();
  await phone.getByRole("menuitem", { name: "Apagar conta" }).click();
  const goodbye = phone.getByRole("alertdialog", { name: "Apagar sua conta?" });
  await atRest(goodbye);
  await goodbye.getByRole("checkbox", { name: "Quero apagar tudo" }).click();
  const confirm = goodbye.getByRole("button", { name: "Apagar conta" });
  await expect(confirm).toBeEnabled();
  await photograph(phone, "delete-account");
  await confirm.click();
  await expect(
    phone.getByRole("heading", { name: "Sua conta foi apagada" })
  ).toBeVisible();
  await photograph(phone, "deleted");
});
