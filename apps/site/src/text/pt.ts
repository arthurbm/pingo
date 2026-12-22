import { PINGO_IS_OPEN } from "../settings.ts";
import type { Story } from "./story.ts";
import { decisions } from "./story.ts";

/** The original. */
export const pt: Story = {
  dropped: {
    items: [
      {
        name: "código, ativação e PIN",
        stayed: PINGO_IS_OPEN
          ? "a conta que você já tem, sem nada para decorar."
          : "a conta que você já tem, e só ela. Está a caminho e chega antes da abertura.",
        why: PINGO_IS_OPEN
          ? "Este existiu. Para entrar, você ativava o navegador, guardava um código de recuperação e, no trabalho, ainda digitava um PIN que chegava por e-mail. Três fechaduras num bloco de notas. Bastou usar de verdade para ver o exagero."
          : "Este ainda existe, e está de saída. Para entrar, você ativa o navegador, guarda um código de recuperação e, no trabalho, ainda digita um PIN que chega por e-mail. Três fechaduras num bloco de notas. Bastou usar de verdade para ver o exagero.",
      },
      {
        name: "área de transferência",
        stayed: "uma caixa de entrada, que guarda até você chegar.",
        why: "Copiar aqui e colar lá, na hora. Só que um estava no bolso e o outro, desligado.",
      },
      {
        name: "campo pequeno",
        stayed: "a página inteira.",
        why: "Uma caixinha em cima das notas recentes. Às vezes a ideia dura cinco minutos e não cabe nela.",
      },
      {
        name: "botão de salvar",
        stayed: "salvar sozinho, enquanto você escreve.",
        why: "Quem está atravessando a rua não lembra de salvar.",
      },
      {
        name: "segundo editor",
        stayed: "um +, que guarda a nota atual e abre outra.",
        why: "Um para anotar correndo, outro para escrever com calma. Você teria que escolher antes de saber o tamanho da ideia.",
      },
      {
        name: "caderno",
        stayed: "uma gota contente.",
        why: "Capa e espiral na tela. Bonito, e igual a todos os outros.",
      },
      {
        name: "fila de revisão",
        stayed: "nada. Ideia parada não cobra ninguém.",
        why: "Uma lista de ideias esperando a sua decisão, toda semana. Para isso você já tem boletos.",
      },
    ],
    say: "O Pingo quase teve tudo isto. Uma parte chegou a existir.",
    stayed: "Ficou",
    word: { lines: ["caıu"], says: "caiu" },
  },
  flight: {
    carry: "Levar para o computador",
    delivered: "Chegou!",
    field: "Sua ideia",
    identical: {
      say: "Vai igual. Até a maiúscula fora do lugar.",
      sheets: [
        `refatora o cálculo do frete

- NÃO mexe no checkout
- cep vazio devolve 422:
    { "erro": "informe o cep" }
- roda os testes  ANTES de me chamar`,
        `bolo da tia Lu

3 ovos
1 xícara (a AZUL) de açúcar
no forno velho, 10 min a mais`,
        "oii, chego 19h!! leva gelo",
      ],
      text: "Um prompt comprido para o seu agente de código. A receita da tia. Aquela mensagem que você escreve três vezes antes de mandar. O Pingo não põe negrito, não troca as aspas e não arruma o espaço que sobrou. Você copia, cola, e sai o mesmo texto que entrou.",
    },
    privacy: "O que você escrever aqui não sai desta página.",
    say: "Você escreve. O Pingo leva.",
    try: "Escreva a sua e aperte o\u00a0+",
    there: { lines: ["alı"], says: "ali" },
    word: { lines: ["daquı"], says: "daqui" },
  },
  folder: "pt",
  footer: {
    code: "Código aberto",
    privacy: "Privacidade",
    terms: "Termos",
  },
  go: {
    closed: {
      button: "Ver o código",
      text: "O Pingo abre em breve para todo mundo. Até lá, dá para ver como ele é feito.",
    },
    open: {
      button: "Abrir o Pingo",
      text: "É só entrar com o Google e escrever.",
    },
    say: "A próxima ideia já está a caminho.",
    soon: "Abre em breve",
    word: { lines: ["vaı"], says: "vai" },
  },
  idea: {
    caught: "Peguei!",
    fading: {
      say: "Enquanto você procura onde anotar, ela vai embora.",
      steps: [
        {
          text: "e se a festa fosse no quintal, com a mesa da vó e um varal de luz?",
          when: "agora",
        },
        {
          text: "e se a festa fosse no quintal, com a mesa da vó e",
          when: "um passo",
        },
        { text: "festa. tinha uma mesa?", when: "dois passos" },
        { text: "era boa demais, isso é certo", when: "três passos" },
      ],
      text: [
        "Achar o aplicativo, escolher a pasta, pensar num título. Quando o cursor finalmente pisca, você só lembra que a ideia era boa.",
        "O Pingo já abre pronto para você escrever. Digite ou dite, uma linha ou cinco minutos. Ele salva enquanto você escreve, então não sobra nada para lembrar. É só pôr o celular de volta no bolso.",
      ],
    },
    say: ["A ideia chega no meio da caminhada.", "Três passos depois, já era."],
    text: "O Pingo pega na hora. Você escreve no celular e continua andando. Depois, o texto te espera no computador.",
    word: { lines: ["ıdeıa"], says: "ideia" },
  },
  insist: {
    say: "Isso o Pingo não sabe fazer.",
    text: "Nenhuma pilha para revisar no domingo. Nada para organizar antes de escrever. Nenhuma notificação cobrando. A ideia fica guardada, quieta, até você querer.",
    tidying: {
      folders: [
        "novo",
        "novo (2)",
        "ver depois",
        "IMPORTANTE",
        "importante mesmo",
        "ideias",
        "ideias boas",
        "diversos",
        "janeiro",
        "não apagar",
      ],
      say: "Ferramenta que pede arrumação vira mais uma tarefa.",
      text: [
        "Pôr numa pasta na hora é fácil. Difícil é voltar meses depois e entender por que ela se chamava assim.",
        "No Pingo, coleção é opcional. E o que parece descartável hoje pode ser justo o que você vai procurar no ano que vem. Por isso ele guarda sem perguntar para quê.",
      ],
    },
    word: { lines: ["ınsıs", "tır"], says: "insistir" },
  },
  lost: {
    back: "Voltar para o começo",
    say: "Esta página sumiu antes que alguém anotasse.",
    title: "Esta página sumiu",
    word: { lines: ["sumıu"], says: "sumiu" },
  },
  meta: {
    description:
      "Escreva no celular e continue andando. O Pingo guarda o texto igualzinho, e ele te espera no computador.",
    title: "Pingo: anote antes que a ideia suma",
  },
  name: {
    inside: {
      items: [
        {
          link: {
            href: decisions.durableObjects,
            text: "Por que Durable Objects",
          },
          name: "Uma casa para cada pessoa",
          text: "Suas notas moram num Durable Object da Cloudflare que é só seu, com SQLite dentro. Guardar e avisar os outros aparelhos acontece no mesmo lugar.",
        },
        {
          link: {
            href: decisions.search,
            text: "Por que a busca roda na página",
          },
          name: "Busca que não pergunta ao servidor",
          text: "O navegador já tem as notas que pode ver, então procura nelas ali mesmo. No trabalho, o que você não liberou nem chegou lá para vazar.",
        },
        {
          name: "Effect dos dois lados",
          text: "O servidor e o app dividem os mesmos tipos em Effect. Se um lado muda o combinado, o outro avisa antes de publicar.",
        },
        {
          name: "Esta página",
          text: "Astro monta o texto, e GSAP faz o Pingo voar. Sem JavaScript, a história continua inteira.",
        },
      ],
      say: "Para quem gosta de ver por dentro",
    },
    maker: {
      after:
        ", que queria uma caixa de entrada para usar de verdade e uma boa desculpa para aprender Cloudflare e Effect.",
      before: "O Pingo foi criado por ",
      name: "Arthur",
    },
    say: "Uma gota pequena. Um pingo de tinta. O ping de um aparelho para o outro. E o pontinho do i, que ele foi esta página inteira.",
    word: { lines: ["pın", "go"], says: "pingo" },
  },
  note: "ligar pra tia Lu e pegar a receita do bolo. anotar DESSA vez",
  off: {
    day: [
      { at: "7h40", text: "Você escreve no celular, andando." },
      { text: "O texto fica com o Pingo." },
      { at: "21h10", text: "Você liga o computador, e ele já está lá." },
    ],
    dayLabel: "Um dia do texto",
    meet: "Celular e computador quase nunca se encontram.",
    noSignal:
      "Ficou sem sinal no caminho? O texto espera no celular e segue viagem quando a conexão voltar.",
    say: "Quando ela chega, o seu computador está em casa. Desligado.",
    text: "Para jogar o texto direto de um aparelho para o outro, os dois teriam que estar acordados na mesma hora. Por isso o Pingo é uma caixa de entrada. Ele recebe, guarda e espera você chegar.",
    word: { lines: ["deslı", "gado"], says: "desligado" },
  },
  pile: {
    copied: "Copiado",
    find: {
      key: "Enter",
      say: "Digite só o pedaço que você lembra.",
      text: [
        "As outras saem da frente. Enter copia o texto, e você volta para o que estava fazendo.",
        "Com acento, sem acento, tudo em maiúscula. A busca não liga.",
      ],
      typed: "receita do b",
    },
    notes: [
      "medir a janela da cozinha",
      "acampar em julho? ver preço de barraca",
      "nome do filme do submarino",
      "trocar a pilha do controle",
      "senha do wi-fi do sítio (perguntar)",
      "aprender a fazer pão",
      "frase boa pro discurso do Caio",
      "por que o céu fica verde antes do granizo?",
      "devolver o guarda-chuva da Nina",
      "loja que conserta mochila",
      "e se o app tivesse som?",
      "vacina do gato",
      "ligar pro encanador DE NOVO",
      "playlist da viagem",
      "tinta azul, mas não tão azul",
      "ideia de presente: aquele livro do farol",
      "revisar o texto do convite",
      "cadeira que range",
    ],
    say: "Você abre o computador por causa de uma ideia. Outras quarenta puxam a sua manga.",
    text: "Era só pegar a receita. Meia hora depois, você está comparando preço de barraca.",
    word: { lines: ["pı", "lha"], says: "pilha" },
  },
  play: {
    echo: [
      ["ıdeıa", "deslıgado"],
      ["daquı", "alı", "pılha"],
      ["ınvısível", "caıu"],
      ["ınsıstır"],
    ],
    lines: {
      day: "Guardei!",
      dig: "Tá aqui!",
      dodge: "Opa!",
      find: "É essa.",
      folders: "Com licença…",
      go: "Bora?",
      here: "Pode escrever.",
      home: "Aqui pode.",
      inside: "Eu moro aqui.",
      kept: "Já salvei.",
      lost: "Qual era mesmo?",
      name: "Sou eu!",
      place: "Não conto.",
      same: "Nem encostei.",
    },
    pause: "Parar o movimento",
    recolor: "Mudar a cor do Pingo",
    resume: "Ligar o movimento",
    secrets: ["Shhh.", "Que notas?", "Zzz… não vi nada."],
  },
  skip: "Ir para o texto",
  tag: "pt-BR",
  work: {
    allowed: [
      "pauta da reunião de quinta",
      "trocar a cor do botão no formulário",
    ],
    choice: "De onde você está olhando",
    home: {
      label: "Nos seus aparelhos",
      say: "Nos seus aparelhos, você vê tudo.",
    },
    job: {
      label: "No trabalho",
      say: "No trabalho, só aparece o que você liberou.",
    },
    place: {
      honest:
        "O que você escreve viaja criptografado e fica criptografado no servidor. Não é de ponta a ponta: quem cuida do servidor consegue, tecnicamente, ler.",
      link: "Como o Pingo cuida dos seus dados",
      say: "O computador do trabalho não é lugar para tudo que passa pela sua cabeça.",
      text: [
        "E às vezes nem dá para instalar nada nele. Lá, o Pingo é uma aba do navegador. Ela recebe só as coleções que você escolheu, e mais nada.",
        "Quem escolhe é você, do seu próprio aparelho. E dá para encerrar o acesso de longe.",
      ],
    },
    privateNote: "presente da Bia: o livro do farol",
    word: {
      hidden: "invisível",
      seen: { lines: ["vısí", "vel"], says: "visível" },
    },
  },
};
