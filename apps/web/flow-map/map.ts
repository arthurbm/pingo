/**
 * The flows of the app and the scenes of the landing page, in the words the
 * owner reads: this is the file to edit when a screen or a path changes.
 * `draw.ts` photographs each screen, `write-map.ts` puts everything in one page
 * and `viewer.html` draws it.
 */

/** Where the photographs wait: one per screen and theme. */
export const PHOTOS = "flow-map/output/photos";
export const PAGE = "flow-map/output/pingo-flow-map.html";

interface Lane {
  /** Why its screens are the same in both themes, when they are. */
  readonly always?: string;
  readonly icon: string;
  readonly name: string;
  readonly rows: readonly RowId[];
}

/** One band of the canvas per place, from top to bottom. */
export const lanes: readonly Lane[] = [
  {
    always: "Sempre em Mel: a página inicial não tem outro tema.",
    icon: "globe",
    name: "Página inicial",
    rows: ["site", "site-phone"],
  },
  {
    icon: "computer",
    name: "Computador pessoal",
    rows: ["computer", "computer-2"],
  },
  { icon: "phone", name: "Celular", rows: ["phone", "phone-2"] },
  {
    always:
      "Sempre em Mel, com o Pingo laranja: o computador do trabalho não guarda escolhas suas.",
    icon: "briefcase",
    name: "Computador do trabalho",
    rows: ["work", "work-2"],
  },
];

interface Row {
  /** How far its band goes on below it, for the arrows there. */
  readonly below?: number;
  /** An arrow to another one is drawn as passing to another device. */
  readonly device: "computer" | "phone" | "work";
  readonly height: number;
  /** How far above its screens an arrow from one to another goes. */
  readonly rise?: number;
  /** After a screen's name, to say where it is. */
  readonly where: string;
  readonly width: number;
  /** The top of its screens, in canvas units. */
  readonly y: number;
}
const phone = { height: 340, width: 167 };
const desktop = { height: 258, width: 400 };
const personal = {
  ...desktop,
  device: "computer",
  where: "no computador pessoal",
} as const;
const pocket = { ...phone, device: "phone", where: "no celular" } as const;
const office = {
  ...desktop,
  device: "work",
  where: "no computador do trabalho",
} as const;
export const rows = {
  site: { ...personal, where: "na página inicial, no computador", y: 0 },
  "site-phone": { ...pocket, where: "na página inicial, no celular", y: 348 },
  computer: { ...personal, rise: 90, y: 970 },
  "computer-2": { ...personal, below: 110, y: 1388 },
  phone: { ...pocket, y: 1864 },
  "phone-2": { ...pocket, y: 2364 },
  work: { ...office, y: 2859 },
  "work-2": { ...office, y: 3277 },
} satisfies Record<string, Row>;
type RowId = keyof typeof rows;

interface Screen {
  /** One or two sentences on what the screen is for. */
  readonly about: string;
  /** Marks a door into the app, and says when somebody comes through it. */
  readonly door?: string;
  readonly row: RowId;
  readonly title: string;
  readonly x: number;
}

/** The scenes of the landing page, in its order, named as in apps/site. */
export const scenes = {
  idea: {
    about:
      "A página abre com a ideia que se desfaz no meio da caminhada. O Pingo segura a primeira letra, e o botão “Abrir o Pingo” já está no topo.",
    title: "Ideia",
  },
  off: {
    about:
      "Por que o Pingo é uma caixa de entrada: quando a ideia chega, o computador está em casa, desligado. O texto espera por ele.",
    title: "Desligado",
  },
  flight: {
    about:
      "Quem visita escreve uma nota e vê o Pingo levar o texto do celular para o computador. O que se escreve aqui não sai da página.",
    title: "Daqui, ali",
  },
  pile: {
    about:
      "Uma ideia no meio de tantas outras. Logo abaixo, a página mostra a busca, que acha a nota por um pedaço e copia com Enter.",
    title: "Pilha",
  },
  work: {
    about:
      "No trabalho, só aparece o que você liberou. O botão do alto troca entre o que se vê lá e o que se vê nos seus aparelhos.",
    title: "Invisível",
  },
  dropped: {
    about:
      "O que o Pingo quase teve, como código, PIN e botão de salvar. Cada item diz o que ficou no lugar.",
    title: "Caiu",
  },
  insist: {
    about:
      "O que o Pingo não faz: cobrar, avisar ou pedir arrumação. A ideia fica guardada até você querer.",
    title: "Insistir",
  },
  name: {
    about:
      "De onde vem o nome. Logo abaixo, a página conta quem fez o Pingo e como ele é por dentro.",
    title: "Pingo",
  },
  go: {
    about:
      "O convite final. “Abrir o Pingo” leva à primeira tela do app, onde basta entrar com o Google.",
    title: "Vai",
  },
} as const;
export type SceneId = keyof typeof scenes;
const sceneIds = Object.keys(scenes) as SceneId[];

const landing = <Name extends "site" | "site-phone">(
  row: Name,
  step: number
) => {
  const all = sceneIds.map((id, index): [string, Screen] => [
    `${row}-${id}`,
    {
      ...scenes[id],
      ...(index === 0 && { door: "Primeira vez" }),
      row,
      x: index * step,
    },
  ]);
  return Object.fromEntries(all) as Record<`${Name}-${SceneId}`, Screen>;
};

export const screens = {
  ...landing("site", 510),
  ...landing("site-phone", 309),
  start: {
    about:
      "O Pingo pergunta de quem é o aparelho. No que é seu, basta entrar com qualquer conta Google para abrir todas as suas notas.",
    row: "phone",
    title: "Primeira tela",
    x: 618,
  },
  list: {
    about:
      "Todas as notas, da mais nova para a mais antiga, cada uma na cor da sua coleção. Daqui você lê, copia, busca ou começa outra.",
    door: "Todo dia",
    row: "phone",
    title: "Notas no celular",
    x: 926,
  },
  editor: {
    about:
      "A folha em branco, pronta para escrever ou ditar. Tudo começa na Inbox, que só seus aparelhos pessoais veem.",
    row: "phone",
    title: "Pronto para escrever",
    x: 1235,
  },
  saved: {
    about:
      "A nota é salva sozinha enquanto você escreve. A seta no alto volta para todas.",
    row: "phone",
    title: "Nota salva",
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
      "Os mesmos cartões, só com a coleção liberada e até a hora marcada. Dá para ler, copiar e escrever.",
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
      "Nos ajustes do Pingo, num aparelho seu. Ele conta o que ainda não foi enviado e pede para confirmar duas vezes, porque nada volta.",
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
  "work-write": {
    about:
      "O que você escreve no trabalho fica na coleção liberada e chega ao seu celular. Nada fica guardado neste computador.",
    row: "work",
    title: "Escrever no trabalho",
    x: 2160,
  },
  "computer-read": {
    about:
      "A nota abre por cima dos cartões. Daqui você copia, edita, fixa, arquiva ou põe etiquetas, e Esc volta ao mesmo lugar.",
    row: "computer",
    title: "Nota aberta",
    x: 2160,
  },
  "computer-focus": {
    about:
      "Mostra só uma coleção, ou só uma etiqueta, para o resto não distrair. Muda só o que você vê, nunca quem vê.",
    row: "computer",
    title: "Só uma coleção",
    x: 2700,
  },
  "computer-search": {
    about:
      "Ctrl K busca em todas as notas, também no arquivo, sem ligar para acentos. Enter copia o texto, como no trabalho.",
    row: "computer-2",
    title: "Busca em tudo",
    x: 1380,
  },
  "computer-menu": {
    about:
      "O mesmo menu do celular, no rosto do Pingo. Os ajustes também ficam aqui e mostram as mesmas telas do celular.",
    row: "computer-2",
    title: "Menu no computador",
    x: 1950,
  },
  "computer-collections": {
    about:
      "Crie, edite e escolha as favoritas, que viram atalhos no alto dos cartões. Esc volta às notas.",
    row: "computer-2",
    title: "Coleções no computador",
    x: 2483,
  },
  "computer-labels": {
    about:
      "Mude o nome de uma etiqueta ou exclua. As notas continuam onde estão.",
    row: "computer-2",
    title: "Etiquetas no computador",
    x: 3016,
  },
  "computer-archive": {
    about:
      "As notas que saíram dos cartões, com um botão para trazer cada uma de volta.",
    row: "computer-2",
    title: "Arquivo no computador",
    x: 3549,
  },
  "computer-trash": {
    about:
      "O que foi para a Lixeira fica 30 dias. Restaurar devolve a nota à Inbox, que é privada.",
    row: "computer-2",
    title: "Lixeira no computador",
    x: 4082,
  },
  "computer-appearance": {
    about:
      "Tema e cor do Pingo, só para este computador. O resto da página muda na hora, atrás do painel.",
    row: "computer",
    title: "Aparência no computador",
    x: 3240,
  },
  "note-menu": {
    about:
      "Os três pontos de cada nota: fixar no topo, pôr etiquetas, arquivar ou mover para a Lixeira.",
    row: "phone",
    title: "Menu da nota",
    x: 2162,
  },
  "label-picker": {
    about:
      "Uma nota pode ter várias etiquetas. Elas ajudam a achar e nunca mudam quem vê a nota.",
    row: "phone",
    title: "Etiquetas",
    x: 2471,
  },
  undo: {
    about:
      "Tudo o que tira uma nota da grade pode ser desfeito na hora. No computador, Ctrl Z também desfaz.",
    row: "phone",
    title: "Desfazer",
    x: 2780,
  },
  "both-versions": {
    about:
      "A mesma nota mudou em dois aparelhos? As duas versões ficam. A sua vira uma cópia privada, e você continua nela.",
    door: "Mudou em dois lugares",
    row: "phone",
    title: "As duas versões",
    x: 3089,
  },
  menu: {
    about:
      "Tocar no Pingo abre o que não é sobre uma nota só: coleções, etiquetas, arquivo, Lixeira, computador do trabalho e ajustes.",
    door: "No Pingo",
    row: "phone-2",
    title: "Menu do Pingo",
    x: 2162,
  },
  collections: {
    about:
      "Crie coleções com nome, ícone e cor. As favoritas aparecem primeiro. Excluir uma coleção mantém as notas dela.",
    row: "phone-2",
    title: "Coleções",
    x: 2471,
  },
  labels: {
    about:
      "Todas as suas etiquetas, para mudar o nome ou excluir. As notas continuam onde estão.",
    row: "phone-2",
    title: "Organizar etiquetas",
    x: 2780,
  },
  archive: {
    about:
      "As notas que saíram da grade. A busca ainda encontra todas, e um toque traz cada uma de volta.",
    row: "phone-2",
    title: "Arquivo",
    x: 3089,
  },
  trash: {
    about:
      "O que você joga fora fica aqui por 30 dias. Restaurar devolve a nota à Inbox, que é privada.",
    row: "phone-2",
    title: "Lixeira",
    x: 3398,
  },
  settings: {
    about:
      "O que se muda pouco: aparência, aparelhos com acesso, exportar, sair e apagar a conta.",
    row: "phone-2",
    title: "Ajustes",
    x: 3707,
  },
  appearance: {
    about:
      "Dois temas, Mel e Grafite, e seis cores para o Pingo. Cada tema lembra a cor que você escolheu.",
    row: "phone-2",
    title: "Aparência",
    x: 4016,
  },
  export: {
    about:
      "Baixa todas as notas em um ZIP, uma por arquivo, com o texto exato. Serve de cópia de segurança ou para ir embora.",
    row: "phone-2",
    title: "Exportar notas",
    x: 4325,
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

/** From each scene of the landing page to the next one. */
const scroll = (row: "site" | "site-phone"): readonly Arrow[] =>
  sceneIds.slice(1).map((id, index) => ({
    ...right(0.5),
    from: `${row}-${sceneIds[index] ?? id}`,
    label: "Rola",
    to: `${row}-${id}`,
  }));

export const flows: readonly Flow[] = [
  {
    arrows: [
      {
        ...right(0.5),
        from: "start",
        label: "Entra com o Google",
        to: "list",
      },
    ],
    name: "Primeiro uso",
    start: "start",
    steps: ["start", "list"],
    summary: "Da conta Google à tela das notas, sem cadastro nem convite.",
  },
  {
    arrows: [
      { ...right(0.36), from: "list", label: "Nova nota (+)", to: "editor" },
      { ...right(0.36), from: "editor", label: "Escreve ou dita", to: "saved" },
      {
        enter: ["top", 0.7],
        from: "saved",
        label: "Volta para as notas",
        leave: ["top", 0.3],
        to: "list",
      },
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
    start: "list",
    steps: ["list", "editor", "saved", "offline"],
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
        turn: 0.62,
      },
      {
        enter: ["bottom", 0.594],
        from: "come-back",
        label: "Nota privada",
        labelWidth: 90,
        leave: ["top", 0.21],
        to: "editor",
        turn: 0.38,
      },
      {
        enter: ["top", 0.72],
        from: "saved",
        label: "Volta depois de 15 min",
        leave: ["top", 0.78],
        to: "list",
      },
    ],
    name: "Voltar ao app",
    start: "come-back",
    steps: ["saved", "come-back", "editor", "list"],
    summary:
      "Voltou logo? Continua onde parou. Se o trabalho vê a nota, o Pingo pergunta antes. Depois de 15 minutos, a tela das notas.",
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
        enter: ["top", 0.15],
        from: "computer-notes",
        label: "O celular avisa",
        labelWidth: 130,
        leave: ["bottom", 0.645],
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
        turn: 0.6,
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
        from: "list",
        label: "Abre Ajustes, Aparelhos",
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
        ...right(0.36),
        from: "computer-notes",
        label: "Clica em uma nota",
        labelWidth: 120,
        to: "computer-read",
      },
      {
        ...left(0.62),
        from: "computer-read",
        label: "Esc",
        labelSide: "below",
        side: true,
        to: "computer-notes",
      },
      {
        enter: ["top", 0.5],
        from: "computer-notes",
        label: "Escolhe Trabalho no topo",
        leave: ["top", 0.7],
        to: "computer-focus",
      },
      {
        enter: ["top", 0.7],
        from: "computer-notes",
        label: "Aperta Ctrl K",
        leave: ["bottom", 0.1],
        to: "computer-search",
      },
    ],
    name: "Ler e buscar no computador",
    start: "computer-read",
    steps: [
      "computer-notes",
      "computer-read",
      "computer-focus",
      "computer-search",
    ],
    summary:
      "No computador o Pingo serve para achar e reaproveitar. Escrever também dá, com Ctrl Enter.",
  },
  {
    arrows: [
      {
        enter: ["top", 0.5],
        from: "list",
        label: "Segura o cartão",
        leave: ["top", 0.7],
        to: "note-menu",
      },
      {
        ...right(0.5),
        from: "note-menu",
        label: "Etiquetas",
        to: "label-picker",
      },
      {
        enter: ["bottom", 0.5],
        from: "note-menu",
        label: "Move para a Lixeira",
        leave: ["bottom", 0.5],
        to: "undo",
        turn: 0.15,
      },
    ],
    name: "Organizar uma nota",
    start: "note-menu",
    steps: ["list", "note-menu", "label-picker", "undo"],
    summary:
      "Fixar, etiquetar, arquivar ou jogar fora, sempre com um jeito de voltar atrás.",
  },
  {
    arrows: [
      {
        ...right(0.5),
        from: "work-notes",
        label: "Aperta +",
        to: "work-write",
      },
    ],
    name: "Escrever no trabalho",
    start: "work-write",
    steps: ["work-notes", "work-write"],
    summary:
      "Responder ou continuar um texto no trabalho, sempre dentro da coleção liberada.",
  },
  {
    arrows: [],
    name: "Mudou em dois aparelhos",
    start: "both-versions",
    steps: ["both-versions"],
    summary:
      "Nenhum texto se perde quando a mesma nota muda em dois lugares ao mesmo tempo.",
  },
  {
    arrows: [
      { ...right(0.5), from: "menu", label: "Coleções", to: "collections" },
      {
        enter: ["top", 0.5],
        from: "menu",
        label: "Lixeira",
        leave: ["top", 0.8],
        to: "trash",
        turn: 0.75,
      },
      {
        enter: ["bottom", 0.5],
        from: "menu",
        label: "Etiquetas",
        leave: ["bottom", 0.75],
        to: "labels",
        turn: 0.1,
      },
      {
        enter: ["bottom", 0.5],
        from: "menu",
        label: "Arquivo",
        leave: ["bottom", 0.55],
        to: "archive",
        turn: 0.4,
      },
      {
        enter: ["bottom", 0.5],
        from: "menu",
        label: "Ajustes",
        leave: ["bottom", 0.15],
        to: "settings",
        turn: 1,
      },
      {
        ...right(0.5),
        from: "settings",
        label: "Aparência",
        to: "appearance",
      },
      {
        enter: ["bottom", 0.5],
        from: "settings",
        label: "Exportar notas",
        leave: ["bottom", 0.75],
        to: "export",
        turn: 0.1,
      },
    ],
    name: "Cuidar do Pingo",
    start: "menu",
    steps: [
      "menu",
      "collections",
      "labels",
      "archive",
      "trash",
      "settings",
      "appearance",
      "export",
    ],
    summary: "O que não é sobre uma nota só fica no menu, no rosto do Pingo.",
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
  {
    arrows: [
      {
        enter: ["top", 0.105],
        from: "computer-notes",
        label: "Clica no Pingo",
        labelWidth: 190,
        leave: ["bottom", 0.93],
        to: "computer-menu",
      },
      {
        ...right(0.5),
        from: "computer-menu",
        label: "Coleções",
        to: "computer-collections",
      },
      {
        enter: ["bottom", 0.5],
        from: "computer-menu",
        label: "Etiquetas",
        leave: ["bottom", 0.75],
        to: "computer-labels",
        turn: 0.05,
      },
      {
        enter: ["bottom", 0.5],
        from: "computer-menu",
        label: "Arquivo",
        leave: ["bottom", 0.55],
        to: "computer-archive",
        turn: 0.5,
      },
      {
        enter: ["bottom", 0.5],
        from: "computer-menu",
        label: "Lixeira",
        leave: ["bottom", 0.35],
        to: "computer-trash",
        turn: 0.95,
      },
      {
        enter: ["bottom", 0.5],
        from: "computer-menu",
        label: "Ajustes, Aparência",
        leave: ["top", 0.8],
        to: "computer-appearance",
      },
    ],
    name: "Cuidar pelo computador",
    start: "computer-menu",
    steps: [
      "computer-notes",
      "computer-menu",
      "computer-collections",
      "computer-labels",
      "computer-archive",
      "computer-trash",
      "computer-appearance",
    ],
    summary:
      "O mesmo menu do celular, com cada lista em um painel por cima das notas.",
  },
  {
    arrows: [
      ...scroll("site"),
      {
        enter: ["top", 0.7],
        from: "site-go",
        label: "Abrir o Pingo",
        leave: ["bottom", 0.5],
        to: "start-computer",
        turn: 0.754,
      },
    ],
    name: "Página inicial no computador",
    start: "site-idea",
    steps: [...sceneIds.map((id) => `site-${id}` as const), "start-computer"],
    summary:
      "A história do Pingo, cena por cena, até o botão que abre o app no computador.",
  },
  {
    arrows: [
      ...scroll("site-phone"),
      {
        enter: ["top", 0.5],
        from: "site-phone-go",
        label: "Abrir o Pingo",
        leave: ["bottom", 0.5],
        to: "start",
        turn: 0.055,
      },
    ],
    name: "Página inicial no celular",
    start: "site-phone-idea",
    steps: [...sceneIds.map((id) => `site-phone-${id}` as const), "start"],
    summary:
      "As mesmas cenas na tela estreita, até o botão que abre o app no celular.",
  },
];

/** The band of a screen. */
const laneOf = (id: ScreenId) =>
  lanes.find((lane) => lane.rows.includes(screens[id].row));

/** What a photograph is called, and its theme when it has two. */
export const photosOf = (id: ScreenId): readonly Photo[] =>
  laneOf(id)?.always
    ? [{ name: id, theme: "mel" }]
    : [
        { name: id, theme: "mel" },
        { name: `${id}-grafite`, theme: "grafite" },
      ];
interface Photo {
  readonly name: string;
  readonly theme: "grafite" | "mel";
}
