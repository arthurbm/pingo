import type { World } from "./invented-server.ts";

/** What a moment can do with the phone. */
export interface Phone {
  /** Taps the button or link with this name, or the first row of the list. */
  readonly tap: (name: string) => Promise<void>;
  readonly type: (text: string) => Promise<void>;
  readonly wait: (millis: number) => Promise<void>;
  readonly window: Window & { readonly world: World };
}

interface Moment {
  readonly label: string;
  /** Starts from a new phone, with the empty editor open. */
  readonly play: (phone: Phone) => Promise<void>;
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
];
