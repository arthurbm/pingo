import type { World } from "./invented-server.ts";

/** What a moment can do with the phone or the computer. */
export interface Device {
  /** Picks something from the menu of a card. */
  readonly choose: (card: string, action: string) => Promise<void>;
  /** Clicks what has this name, or the first that this selector finds. */
  readonly click: (name: string) => Promise<void>;
  /** Drags the grip of this card so many cards to the right, and lets go. */
  readonly drag: (card: string, cards: number) => Promise<void>;
  /** Puts the cursor there and presses a key. */
  readonly press: (selector: string, key: string) => Promise<void>;
  readonly tap: (name: string) => Promise<void>;
  readonly type: (text: string) => Promise<void>;
  readonly wait: (millis: number) => Promise<void>;
  readonly window: Window & typeof globalThis & { readonly world: World };
}

interface Moment {
  /** The phone, where nothing else is said. */
  readonly device?: "computer" | "work";
  /** Whether it starts without any note. */
  readonly empty?: boolean;
  readonly label: string;
  /** How many notes are pinned. */
  readonly pins?: number;
  /** Starts from a new device: the empty editor, or the grid. */
  readonly play: (device: Device) => Promise<void>;
  readonly what: string;
}

const FIRST_ROW = "nav li a";

/** Add a moment here and it gets a button. */
export const moments: readonly Moment[] = [
  {
    label: "Guardar com +",
    play: async ({ tap, type, wait }) => {
      await type("Uma ideia para guardar");
      await wait(1200);
      await tap("Nova nota");
    },
    what: "O avião leva o texto, o visto troca o ícone e o Pingo confirma depois do servidor.",
  },
  {
    label: "Uma volta de avião",
    play: async ({ tap }) => {
      await tap("Dar uma volta com o Pingo");
    },
    what: "Um circuito por toque. Escreva no meio para cancelar.",
  },
  {
    label: "Abrir uma nota e voltar",
    play: async ({ tap, wait }) => {
      await tap("Notas");
      await wait(600);
      await tap(FIRST_ROW);
      await wait(900);
      await tap("Voltar às notas");
    },
    what: "A nota desliza sobre a lista e sai pelo mesmo lado.",
  },
  {
    label: "Uma nota chega",
    play: async ({ tap, wait, window: { world } }) => {
      await tap("Notas");
      await wait(900);
      world.arrive();
    },
    what: "As vizinhas abrem espaço e a nova pousa de cima.",
  },
  {
    label: "Uma nota chega com a lista rolada",
    play: async ({ tap, wait, window: phone }) => {
      await tap("Notas");
      await wait(600);
      phone.document
        .querySelector("nav ul")
        ?.closest("section")
        ?.parentElement?.scrollTo({ top: 240 });
      await wait(400);
      phone.world.arrive();
    },
    what: "Nada se mexe. Só o contador aparece.",
  },
  {
    label: "Mandar para o trabalho",
    play: async ({ tap, type, wait }) => {
      await type("Ata da reunião de terça");
      await tap("Destino");
      await wait(500);
      await tap("Trabalho");
    },
    what: "A barra mostra quanto falta para desfazer. O ícone responde quando a nota aparece lá.",
  },
  {
    label: "Ficar sem conexão e voltar",
    play: async ({ type, wait, window: { world } }) => {
      world.turn("off");
      await type("Escrito no metrô");
      await wait(5000);
      world.turn("on");
    },
    what: "Um suspiro, o aviso com a ação e, na volta, um só aceno pela fila toda.",
  },
  {
    label: "Um envio lento",
    play: async ({ type, wait, window: { world } }) => {
      world.turn("slow");
      await type("Vai demorar um pouco");
      await wait(8000);
      world.turn("on");
    },
    what: "Depois de dois segundos ele acompanha o avião, no máximo duas vezes.",
  },
  {
    label: "Um texto recusado",
    play: async ({ type, wait, window: { world } }) => {
      await type("Primeira versão");
      await wait(1300);
      world.turn("refusing");
      await type(" e a segunda");
      await wait(3000);
      world.turn("on");
    },
    what: "Um susto, e a pose fica junto do texto e das saídas.",
  },
  {
    label: "Copiar",
    play: async ({ tap, wait }) => {
      await tap("Notas");
      await wait(600);
      await tap("Copiar texto");
    },
    what: "O aviso sobe e o Pingo pisca.",
  },
  {
    label: "Um aparelho novo entrou",
    play: ({ window: { world } }) => Promise.resolve(world.signIn()),
    what: "O aviso desce do topo.",
  },
  {
    label: "Uma busca sem resultado",
    play: async ({ tap, wait, window: phone }) => {
      await tap("Notas");
      await wait(600);
      await tap("Buscar notas");
      await wait(400);
      const field = phone.document.querySelector<HTMLInputElement>(
        "input[role=combobox]"
      );
      field?.focus();
      phone.document.execCommand("insertText", false, "xilofone");
    },
    what: "Um suspiro só, que as próximas letras não repetem.",
  },
  {
    label: "Soneca",
    play: () => Promise.resolve(),
    what: "Deixe o telefone quieto por 22 segundos. Depois de três respirações ele para.",
  },
  {
    device: "computer",
    label: "Abrir um cartão e fechar",
    play: async ({ click, press, wait }) => {
      await click("[data-item]:nth-child(3) [data-card]");
      await wait(1100);
      await click("[data-panel] [title='Voltar às notas']");
      await wait(900);
      await press("[data-item]:nth-child(5) [data-card]", "Enter");
      await wait(900);
      await press("[data-panel]", "Escape");
    },
    what: "O cartão cresce até virar a nota e volta para o lugar. Depois, o mesmo pelo teclado: na hora.",
  },
  {
    device: "computer",
    label: "Uma nota chega na grade",
    play: ({ window: { localStorage, world } }) => {
      localStorage.setItem("pingo-first-delivery", "yes");
      world.arrive();
      return Promise.resolve();
    },
    what: "As vizinhas abrem espaço, a nova pousa com “Nova” e o Pingo dá uma olhadinha.",
  },
  {
    device: "computer",
    label: "A primeira nota de outro aparelho",
    play: ({ window: { localStorage, world } }) => {
      localStorage.removeItem("pingo-first-delivery");
      world.arrive();
      return Promise.resolve();
    },
    what: "Um avião traz a nota e o Pingo comemora. Só uma vez em cada navegador.",
  },
  {
    device: "computer",
    label: "Copiar no cartão",
    play: ({ click }) =>
      click("[data-item]:nth-child(2) [title='Copiar texto']"),
    what: "O ícone vira um visto por 1,2 s, e o Pingo pisca no aviso.",
  },
  {
    device: "computer",
    label: "Arquivar e desfazer",
    play: async ({ click, wait }) => {
      await click("[data-item]:nth-child(2) [title='Arquivar']");
      await wait(1300);
      await click("Desfazer");
    },
    what: "O cartão sai, as vizinhas fecham o espaço, e desfazer faz o caminho de volta.",
  },
  {
    device: "computer",
    label: "Arquivar dez seguidas",
    play: async ({ click, wait }) => {
      for (let index = 0; index < 10; index += 1) {
        // biome-ignore lint/performance/noAwaitInLoops: one after the other.
        await click("[data-item]:nth-child(2) [title='Arquivar']");
        await wait(160);
      }
    },
    what: "Cada uma continua de onde a anterior estava. Uma olhadinha só para todas.",
  },
  {
    device: "computer",
    label: "Fixar e desafixar",
    pins: 2,
    play: async ({ choose, wait }) => {
      await choose(
        "ul:not([data-sortable-item]) > [data-item]:nth-child(6)",
        "Fixar"
      );
      await wait(1400);
      await choose("[data-sortable-item]", "Desafixar");
    },
    what: "O cartão viaja até as fixadas e volta para o seu lugar.",
  },
  {
    device: "computer",
    label: "Arrastar uma fixada",
    pins: 5,
    play: ({ drag }) => drag("[data-sortable-item]", 1.7),
    what: "Ela sobe um pouco, segue o ponteiro, as outras abrem espaço e ela pousa.",
  },
  {
    device: "computer",
    label: "Duas versões de uma nota",
    play: async ({ click, type, wait, window: page }) => {
      await click("[data-item]:nth-child(4) [data-card]");
      await wait(500);
      await click("[data-panel] [title='Editar']");
      await wait(500);
      page.world.turn("off");
      await type(" e mais isto");
      await click("Concluir");
      await wait(400);
      await click("[data-panel] [title='Voltar às notas']");
      await wait(500);
      // With the cursor on a card, the grid would only count it.
      if (page.document.activeElement instanceof page.HTMLElement) {
        page.document.activeElement.blur();
      }
      page.world.turn("conflicting");
    },
    what: "A cópia sai de trás da original, e o Pingo confirma que nada se perdeu.",
  },
  {
    device: "computer",
    label: "Filtrar",
    play: async ({ click, wait }) => {
      await click("[data-place=inbox]");
      await wait(1100);
      await click("Mostrar tudo");
    },
    what: "Só o filtro aparece aos poucos. Os cartões trocam na hora.",
  },
  {
    device: "computer",
    label: "Esvaziar a lixeira",
    play: async ({ click, wait, window: { world } }) => {
      world.throwAway(world.notes().slice(0, 5));
      await click("Pingo, menu");
      await wait(400);
      await click("Lixeira");
      await wait(700);
      await click("Esvaziar");
      await wait(600);
      await click("[role=alertdialog] button:last-of-type");
    },
    what: "As que aparecem somem juntas.",
  },
  {
    device: "computer",
    empty: true,
    label: "A grade vazia",
    play: async ({ click, wait }) => {
      await wait(1500);
      await click("Dar uma volta com o Pingo");
    },
    what: "O Pingo espera no avião, segue o mouse com os olhos e dá uma volta por clique.",
  },
  {
    device: "computer",
    label: "Trocar a cor da gota",
    play: async ({ click, wait }) => {
      await click("Pingo, menu");
      await wait(400);
      await click("Aparência");
      await wait(700);
      for (const name of ["Menta", "Goiaba", "Céu", "Laranja"]) {
        // biome-ignore lint/performance/noAwaitInLoops: one after the other.
        await click(name);
        await wait(800);
      }
    },
    what: "A cor nova sobe dentro da gota, e a escolhida dá um pulinho.",
  },
  {
    device: "computer",
    label: "Trocar o tema",
    play: async ({ click, wait }) => {
      await click("Pingo, menu");
      await wait(400);
      await click("Aparência");
      await wait(700);
      await click("Grafite");
      await wait(1000);
      await click("Mel");
    },
    what: "Uma passagem curta de Mel para Grafite, e de volta.",
  },
  {
    device: "work",
    label: "O celular libera este computador",
    play: async ({ wait, window: { world } }) => {
      await wait(1000);
      world.answer("Approved");
    },
    what: "Um avião pousa no QR code, as notas entram assim que chegam e o Pingo comemora por cima. A resposta leva até 2 s.",
  },
  {
    device: "work",
    label: "O pedido foi recusado ou venceu",
    play: async ({ click, wait, window: { world } }) => {
      await wait(1000);
      world.answer("Refused");
      await wait(4000);
      await click("Mostrar outro código");
      await wait(1200);
      world.answer("Expired");
    },
    what: "O código apaga até 40% e um novo pedido fica ao lado.",
  },
  {
    label: "Liberar um computador",
    play: async ({ click, wait, window: phone }) => {
      phone.history.pushState(null, "", "/allow/0123456789abcdefghijkl");
      phone.dispatchEvent(new PopStateEvent("popstate"));
      await wait(900);
      await click("Trabalho");
      await click("Permitir acesso");
    },
    what: "No telefone, o Pingo confirma e um avião sai pelo topo.",
  },
];
