/**
 * The flows of the app, in the words the owner reads: this is the file to edit
 * when a screen or a path changes. `draw.ts` photographs each screen,
 * `write-map.ts` puts everything in one page and `viewer.html` draws it.
 */

/** Where the photographs wait, one per screen. */
export const PHOTOS = "flow-map/output/photos";
export const PAGE = "flow-map/output/pingo-flow-map.html";

/** One band of the canvas per device, from top to bottom. */
export const lanes = [
  { icon: "computer", name: "Computador pessoal", rows: ["computer"] },
  { icon: "phone", name: "Celular", rows: ["phone", "phone-2"] },
  {
    icon: "briefcase",
    name: "Computador do trabalho",
    rows: ["work", "work-2"],
  },
] as const;

/** Each row: the top of its screens and their size, in canvas units. */
const phone = { height: 340, width: 167 };
const desktop = { height: 258, width: 400 };
export const rows = {
  computer: { ...desktop, y: 0 },
  phone: { ...phone, y: 442 },
  "phone-2": { ...phone, y: 942 },
  work: { ...desktop, y: 1437 },
  "work-2": { ...desktop, y: 1855 },
};

interface Screen {
  /** One or two sentences on what the screen is for. */
  readonly about: string;
  /** Marks a door into the app, and says when somebody comes through it. */
  readonly door?: string;
  readonly row: keyof typeof rows;
  readonly title: string;
  readonly x: number;
}

export const screens = {
  start: {
    about:
      "O Pingo pergunta de quem é o aparelho. No que é seu, basta entrar com qualquer conta Google para abrir todas as suas notas.",
    door: "Primeira vez",
    row: "phone",
    title: "Primeira tela",
    x: 618,
  },
  editor: {
    about:
      "A folha em branco, pronta para escrever ou ditar. Tudo começa na Inbox, que só seus aparelhos pessoais veem.",
    door: "Todo dia",
    row: "phone",
    title: "Pronto para escrever",
    x: 926,
  },
  saved: {
    about:
      "A nota é salva sozinha enquanto você escreve. O botão + guarda esta e já abre outra.",
    row: "phone",
    title: "Nota salva",
    x: 1235,
  },
  list: {
    about:
      "Todas as notas, da mais nova para a mais antiga. Daqui você lê, copia, edita ou busca.",
    row: "phone",
    title: "Lista de notas",
    x: 1544,
  },
  offline: {
    about:
      "Sem internet, você continua escrevendo e a nota fica guardada no celular. Quando o sinal volta, ela é enviada sozinha.",
    row: "phone-2",
    title: "Sem internet",
    x: 618,
  },
  "come-back": {
    about:
      "Você saiu do app e voltou logo, com uma nota que o trabalho vê aberta. O Pingo pergunta antes de deixar escrever nela.",
    row: "phone-2",
    title: "Continuar ou separar?",
    x: 990,
  },
  "start-computer": {
    about:
      "A mesma pergunta em outro aparelho seu. Ele não precisa de aprovação: entra com o Google e já mostra tudo.",
    door: "Computador novo",
    row: "computer",
    title: "Outro aparelho seu",
    x: 1080,
  },
  arrival: {
    about:
      "Seus outros aparelhos avisam que este entrou, na hora ou na próxima vez que abrirem. Se não for seu, você encerra o acesso ali mesmo.",
    row: "phone",
    title: "Este aparelho é seu?",
    x: 1853,
  },
  "computer-notes": {
    about:
      "Todas as notas em cartões, da mais nova para a mais antiga, prontas para copiar. Clique em uma para ler. O que você escreve no celular chega aqui na hora.",
    row: "computer",
    title: "Notas no computador",
    x: 1620,
  },
  "start-work": {
    about:
      "No trabalho você não entra em conta nenhuma nem instala nada. Escolha “Computador do trabalho”.",
    door: "No trabalho",
    row: "work",
    title: "Computador do trabalho",
    x: 540,
  },
  "work-qr": {
    about:
      "O QR code é só um pedido, que vale uma vez e por 10 minutos. Nada seu aparece aqui antes de você liberar.",
    row: "work",
    title: "QR code do pedido",
    x: 1080,
  },
  "type-code": {
    about:
      "O celular não leu o QR code? No menu do Pingo, digite o código curto que aparece no computador.",
    row: "phone-2",
    title: "Digitar o código",
    x: 309,
  },
  "approve-work": {
    about:
      "Confira o número na tela do computador e decida o que ele vê e por quanto tempo. O resto das notas nunca chega lá.",
    row: "phone-2",
    title: "Liberar o trabalho",
    x: 1310,
  },
  "work-notes": {
    about:
      "Os mesmos cartões, só com a coleção liberada e até a hora marcada. Dá para ler e copiar, mas não para editar.",
    row: "work",
    title: "Notas no trabalho",
    x: 1620,
  },
  destination: {
    about:
      "Cada nota vai para a Inbox, que é privada, ou para uma coleção sua, como Trabalho. A tela diz quem vê cada lugar.",
    row: "phone-2",
    title: "Onde guardar",
    x: 1570,
  },
  hold: {
    about:
      "Escolheu Trabalho por engano? Você tem 5 segundos para desfazer antes que a nota apareça lá.",
    row: "phone-2",
    title: "5 s para desfazer",
    x: 1853,
  },
  search: {
    about:
      "Ctrl K abre a busca, que não liga para acentos nem maiúsculas. No trabalho, ela procura só no que foi liberado. Funciona também no celular e no seu computador.",
    row: "work-2",
    title: "Busca",
    x: 1620,
  },
  copied: {
    about:
      "Enter copia o texto exatamente como foi escrito e fecha a busca. É só colar onde precisar.",
    row: "work-2",
    title: "Texto copiado",
    x: 1080,
  },
  ending: {
    about:
      "Nos últimos 10 minutos, o topo da tela avisa a hora em que o acesso acaba.",
    row: "work-2",
    title: "Acesso quase no fim",
    x: 540,
  },
  browsers: {
    about:
      "A lista dos aparelhos que têm acesso. Você encerra qualquer um deles pelo celular, mesmo de longe.",
    row: "phone-2",
    title: "Encerrar acesso",
    x: 0,
  },
  "delete-account": {
    about:
      "No menu do Pingo, num aparelho seu. Ele conta o que ainda não foi enviado e pede para confirmar duas vezes, porque nada volta.",
    door: "Para ir embora",
    row: "phone",
    title: "Apagar a conta?",
    x: 309,
  },
  deleted: {
    about:
      "Tudo foi apagado, e os outros aparelhos e computadores do trabalho saem também. Entrar de novo começa um Pingo vazio.",
    row: "phone",
    title: "Conta apagada",
    x: 0,
  },
  ended: {
    about:
      "As notas somem do computador do trabalho quando o prazo acaba ou quando você encerra pelo celular. Para voltar, é preciso liberar de novo.",
    row: "work-2",
    title: "Acesso encerrado",
    x: 0,
  },
} as const satisfies Record<string, Screen>;

export type ScreenId = keyof typeof screens;
type Side = "bottom" | "left" | "right" | "top";
/** A side of a screen and how far along it, from 0 to 1. */
type Point = readonly [side: Side, along: number];

interface Arrow {
  /** The arrow goes there and comes back. */
  readonly both?: boolean;
  readonly enter?: Point;
  readonly from: ScreenId;
  /** What the person does, or what happens. */
  readonly label: string;
  /** Above or below its line. On the line when absent. */
  readonly labelSide?: "above" | "below";
  /** Where it wraps, when it needs less room than its line has. */
  readonly labelWidth?: number;
  readonly leave?: Point;
  /** Less important than the path of the flow. */
  readonly side?: boolean;
  readonly to: ScreenId;
  /** Where an arrow that turns does so: 0 near its start, 1 near its end. */
  readonly turn?: number;
}

interface Flow {
  readonly arrows: readonly Arrow[];
  readonly name: string;
  /** The screen that carries the number of the flow. */
  readonly start: ScreenId;
  /** In reading order. */
  readonly steps: readonly ScreenId[];
  readonly summary: string;
}

const right = (at: number) =>
  ({
    enter: ["left", at],
    labelSide: "above",
    leave: ["right", at],
  }) as const;
const left = (at: number) =>
  ({
    enter: ["right", at],
    labelSide: "above",
    leave: ["left", at],
  }) as const;

export const flows: readonly Flow[] = [
  {
    arrows: [
      {
        ...right(0.5),
        from: "start",
        label: "Entra com o Google",
        to: "editor",
      },
    ],
    name: "Primeiro uso",
    start: "start",
    steps: ["start", "editor"],
    summary:
      "Da conta Google à primeira folha em branco, sem cadastro nem convite.",
  },
  {
    arrows: [
      { ...right(0.36), from: "editor", label: "Escreve ou dita", to: "saved" },
      {
        ...left(0.62),
        from: "saved",
        label: "Nova nota (+)",
        labelSide: "below",
        to: "editor",
      },
      { ...right(0.5), from: "saved", label: "Abre as notas", to: "list" },
      {
        both: true,
        enter: ["top", 0.5],
        from: "editor",
        label: "Sinal cai e volta",
        leave: ["bottom", 0.3],
        side: true,
        to: "offline",
        turn: 0.48,
      },
    ],
    name: "Captura do dia a dia",
    start: "editor",
    steps: ["editor", "saved", "offline", "list"],
    summary:
      "Abrir, escrever e seguir a vida. O Pingo salva sozinho, com ou sem internet.",
  },
  {
    arrows: [
      {
        enter: ["top", 0.6],
        from: "saved",
        label: "Volta antes de 15 min",
        labelWidth: 150,
        leave: ["bottom", 0.1],
        to: "come-back",
        turn: 0.5,
      },
      {
        enter: ["bottom", 0.594],
        from: "come-back",
        label: "Nota privada",
        labelWidth: 90,
        leave: ["top", 0.21],
        to: "editor",
      },
      {
        enter: ["top", 0.72],
        from: "saved",
        label: "Volta depois de 15 min",
        leave: ["top", 0.78],
        to: "editor",
      },
    ],
    name: "Voltar ao app",
    start: "come-back",
    steps: ["saved", "come-back", "editor"],
    summary:
      "Voltou logo? Continua onde parou. Se o trabalho vê a nota, o Pingo pergunta antes. Depois de 15 minutos, folha nova.",
  },
  {
    arrows: [
      {
        ...right(0.5),
        from: "start-computer",
        label: "Entra com o Google",
        to: "computer-notes",
      },
      {
        enter: ["top", 0.5],
        from: "computer-notes",
        label: "O celular avisa",
        leave: ["bottom", 0.791],
        to: "arrival",
      },
    ],
    name: "Usar em outro aparelho seu",
    start: "start-computer",
    steps: ["start-computer", "computer-notes", "arrival"],
    summary:
      "A mesma conta Google abre as mesmas notas, e os outros aparelhos ficam sabendo.",
  },
  {
    arrows: [
      {
        ...right(0.5),
        from: "start-work",
        label: "Mostra o QR code",
        to: "work-qr",
      },
      {
        enter: ["bottom", 0.15],
        from: "work-qr",
        label: "Lê com a câmera do celular",
        labelWidth: 190,
        leave: ["top", 0.6375],
        to: "approve-work",
      },
      {
        enter: ["bottom", 0.5],
        from: "work-qr",
        label: "Sem câmera",
        leave: ["top", 0.2],
        side: true,
        to: "type-code",
        turn: 0.35,
      },
      {
        enter: ["top", 0.3],
        from: "type-code",
        label: "Digita o código",
        leave: ["top", 0.5],
        side: true,
        to: "approve-work",
      },
      {
        enter: ["top", 0.17],
        from: "approve-work",
        label: "Permite por 8 h",
        leave: ["bottom", 0.88],
        to: "work-notes",
        turn: 0.5,
      },
    ],
    name: "Compartilhar com o trabalho",
    start: "start-work",
    steps: ["start-work", "work-qr", "type-code", "approve-work", "work-notes"],
    summary:
      "O computador do trabalho mostra um pedido, e o celular decide o que ele vê e até quando.",
  },
  {
    arrows: [
      {
        enter: ["top", 0.5],
        from: "saved",
        label: "Escolhe onde guardar",
        leave: ["bottom", 0.7],
        to: "destination",
        turn: 0.5,
      },
      {
        ...right(0.36),
        from: "destination",
        label: "Escolhe Trabalho",
        to: "hold",
      },
      {
        ...left(0.62),
        from: "hold",
        label: "Desfaz",
        labelSide: "below",
        side: true,
        to: "destination",
      },
      {
        enter: ["top", 0.79],
        from: "hold",
        label: "Passam 5 s",
        leave: ["bottom", 0.497],
        to: "work-notes",
      },
    ],
    name: "Mandar uma nota para o trabalho",
    start: "destination",
    steps: ["saved", "destination", "hold", "work-notes"],
    summary:
      "Escolher Trabalho faz a nota aparecer lá, com 5 segundos para mudar de ideia.",
  },
  {
    arrows: [
      {
        enter: ["top", 0.7],
        from: "work-notes",
        label: "Aperta Ctrl K",
        leave: ["bottom", 0.7],
        to: "search",
      },
      { ...left(0.5), from: "search", label: "Aperta Enter", to: "copied" },
    ],
    name: "Buscar e copiar",
    start: "search",
    steps: ["work-notes", "search", "copied"],
    summary:
      "Achar um texto pela metade que você lembra e copiar sem tirar a mão do teclado.",
  },
  {
    arrows: [
      {
        enter: ["top", 0.7],
        from: "work-notes",
        label: "Faltam 10 minutos",
        leave: ["bottom", 0.12],
        to: "ending",
        turn: 0.62,
      },
      { ...left(0.5), from: "ending", label: "O prazo acaba", to: "ended" },
      {
        enter: ["top", 0.5],
        from: "editor",
        label: "Abre o menu, Aparelhos",
        leave: ["bottom", 0.1],
        side: true,
        to: "browsers",
        turn: 0.28,
      },
      {
        enter: ["left", 0.5],
        from: "browsers",
        label: "Encerra pelo celular",
        leave: ["left", 0.5],
        to: "ended",
      },
      {
        enter: ["bottom", 0.4],
        from: "ended",
        label: "Libera de novo",
        leave: ["top", 0.7],
        side: true,
        to: "work-qr",
        turn: 0.78,
      },
    ],
    name: "Fim do acesso",
    start: "ending",
    steps: ["work-notes", "ending", "browsers", "ended"],
    summary:
      "O acesso do trabalho acaba sozinho na hora marcada, ou antes, quando você quiser.",
  },
  {
    arrows: [
      {
        ...left(0.5),
        from: "delete-account",
        label: "Confirma",
        to: "deleted",
      },
    ],
    name: "Apagar a conta",
    start: "delete-account",
    steps: ["delete-account", "deleted"],
    summary:
      "Sair do Pingo de vez, com todas as notas e todos os acessos apagados.",
  },
];
