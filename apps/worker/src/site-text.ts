/** One section of a public page. */
interface Section {
  readonly heading: string;
  readonly paragraphs: readonly string[];
}

interface Page {
  readonly lead: string;
  readonly sections: readonly Section[];
  readonly title: string;
}

interface Catalog {
  readonly back: string;
  readonly home: Page;
  readonly openApp: string;
  readonly otherLanguage: string;
  readonly privacy: Page;
  readonly privacyLink: string;
  readonly sourceCode: string;
  readonly terms: Page;
  readonly termsLink: string;
}

const en: Catalog = {
  back: "About Pingo",
  home: {
    lead: "A private, real-time inbox for thoughts, prompts and snippets across your devices.",
    sections: [
      {
        heading: "Write it down and move on",
        paragraphs: [
          "Pingo opens on an empty page. What you write saves itself and shows up on your phone and your computer within moments, ready to copy exactly as you typed it.",
        ],
      },
      {
        heading: "By invitation",
        paragraphs: [
          "Pingo is small and personal. Only people its operator invited can use it.",
        ],
      },
      {
        heading: "Why it asks for Google",
        paragraphs: [
          "You sign in with Google so Pingo knows it is you. It receives your email address and your Google account identifier, uses them only for that, and has no access to anything else in your Google account.",
        ],
      },
    ],
    title: "Pingo",
  },
  openApp: "Open Pingo",
  otherLanguage: "Português",
  privacy: {
    lead: "Last changed on December 22, 2026.",
    sections: [
      {
        heading: "Who can read your notes",
        paragraphs: [
          "Your data is encrypted in transit and at rest, not end to end. The operator can technically read your notes.",
          "Your notes are never shown to other people who use Pingo. They are not sold, used for advertising or used to train AI models.",
        ],
      },
      {
        heading: "What Pingo stores",
        paragraphs: [
          "The notes you write, and when you wrote and changed them.",
          "Your email address and your Google account identifier, which Google sends when you sign in. Pingo uses them only to check your invitation and recognize you.",
          "Which browsers you trust, as a random identifier for each one, and which Collections a work browser may see and until when. A work computer that asks for access is kept for a few minutes, until you answer or its code expires.",
          "The IP address of sign-in and access requests, only to limit repeated attempts.",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "Pingo uses cookies only to keep you signed in and to recognize a browser you trust. There are no analytics or advertising cookies.",
        ],
      },
      {
        heading: "Who else is involved",
        paragraphs: [
          "Pingo runs on Cloudflare, which stores the data and keeps short-lived technical logs of requests. Google confirms who you are when you sign in and does not receive your notes.",
        ],
      },
      {
        heading: "Deleting your data",
        paragraphs: [
          "Permanently deleted notes may remain recoverable in platform backups for up to 30 days.",
          "To have your account and everything in it deleted, ask the person who invited you.",
        ],
      },
    ],
    title: "Privacy",
  },
  privacyLink: "Privacy",
  sourceCode: "Source code",
  terms: {
    lead: "Last changed on December 22, 2026.",
    sections: [
      {
        heading: "Using Pingo",
        paragraphs: [
          "Pingo is for people its operator invited. Your account is yours alone, so do not share it.",
          "Do not use Pingo to break the law, harm others or disturb the service.",
        ],
      },
      {
        heading: "Your notes are yours",
        paragraphs: [
          "You keep every right over what you write. Pingo only stores it and shows it on your devices.",
        ],
      },
      {
        heading: "Keep your Google account safe",
        paragraphs: [
          "Whoever can sign in to your Google account can open every note. If you lose a device, end its access in Pingo and remove it from your Google account too.",
        ],
      },
      {
        heading: "No guarantees",
        paragraphs: [
          "Pingo is a personal project, free of charge and provided as it is. It may fail, change or stop. Keep another copy of anything you cannot lose.",
          "The operator can end an account that breaks these terms.",
        ],
      },
    ],
    title: "Terms",
  },
  termsLink: "Terms",
};

const ptBR: Catalog = {
  back: "Sobre o Pingo",
  home: {
    lead: "Uma caixa de entrada particular e em tempo real para pensamentos, prompts e trechos, em todos os seus aparelhos.",
    sections: [
      {
        heading: "Anote e siga em frente",
        paragraphs: [
          "O Pingo abre em uma página vazia. O que você escreve se salva sozinho e aparece no celular e no computador em instantes, pronto para copiar exatamente como você digitou.",
        ],
      },
      {
        heading: "Por convite",
        paragraphs: [
          "O Pingo é pequeno e pessoal. Só usa quem foi convidado por quem o opera.",
        ],
      },
      {
        heading: "Por que ele pede o Google",
        paragraphs: [
          "Você entra com o Google para o Pingo saber que é você. Ele recebe seu e-mail e o identificador da sua conta Google, usa os dois só para isso e não tem acesso a mais nada da sua conta Google.",
        ],
      },
    ],
    title: "Pingo",
  },
  openApp: "Abrir o Pingo",
  otherLanguage: "English",
  privacy: {
    lead: "Última mudança em 22 de dezembro de 2026.",
    sections: [
      {
        heading: "Quem pode ler suas notas",
        paragraphs: [
          "Seus dados são criptografados em trânsito e em repouso, não de ponta a ponta. Quem opera o Pingo consegue tecnicamente ler suas notas.",
          "Suas notas nunca aparecem para outras pessoas que usam o Pingo. Elas não são vendidas, usadas em publicidade nem usadas para treinar modelos de IA.",
        ],
      },
      {
        heading: "O que o Pingo guarda",
        paragraphs: [
          "As notas que você escreve, e quando você escreveu e mudou cada uma.",
          "Seu e-mail e o identificador da sua conta Google, que o Google envia quando você entra. O Pingo usa os dois só para conferir seu convite e reconhecer você.",
          "Em quais navegadores você confia, com um identificador aleatório para cada um, e quais Coleções um navegador do trabalho pode ver e até quando. O pedido de um computador do trabalho fica guardado por alguns minutos, até você responder ou o código dele vencer.",
          "O endereço IP dos pedidos de entrada e de acesso, só para limitar tentativas repetidas.",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "O Pingo usa cookies só para manter você conectado e reconhecer um navegador em que você confia. Não há cookies de análise nem de publicidade.",
        ],
      },
      {
        heading: "Quem mais participa",
        paragraphs: [
          "O Pingo roda na Cloudflare, que armazena os dados e mantém registros técnicos dos pedidos por pouco tempo. O Google confirma quem você é quando você entra e não recebe suas notas.",
        ],
      },
      {
        heading: "Apagar seus dados",
        paragraphs: [
          "Notas apagadas em definitivo podem continuar recuperáveis nas cópias de segurança da plataforma por até 30 dias.",
          "Para apagar sua conta e tudo o que há nela, peça a quem convidou você.",
        ],
      },
    ],
    title: "Privacidade",
  },
  privacyLink: "Privacidade",
  sourceCode: "Código-fonte",
  terms: {
    lead: "Última mudança em 22 de dezembro de 2026.",
    sections: [
      {
        heading: "Usar o Pingo",
        paragraphs: [
          "O Pingo é para quem foi convidado por quem o opera. Sua conta é só sua, então não a compartilhe.",
          "Não use o Pingo para violar a lei, prejudicar outras pessoas ou atrapalhar o serviço.",
        ],
      },
      {
        heading: "Suas notas são suas",
        paragraphs: [
          "Você mantém todos os direitos sobre o que escreve. O Pingo só guarda e mostra nos seus aparelhos.",
        ],
      },
      {
        heading: "Cuide da sua conta Google",
        paragraphs: [
          "Quem consegue entrar na sua conta Google abre todas as suas notas. Se você perder um aparelho, encerre o acesso dele no Pingo e remova o aparelho da sua conta Google também.",
        ],
      },
      {
        heading: "Sem garantias",
        paragraphs: [
          "O Pingo é um projeto pessoal, gratuito e oferecido como está. Ele pode falhar, mudar ou acabar. Tenha outra cópia do que você não pode perder.",
          "Quem opera o Pingo pode encerrar uma conta que descumpra estes termos.",
        ],
      },
    ],
    title: "Termos",
  },
  termsLink: "Termos",
};

/** Every text of the public pages, by language tag. */
export const siteText = { en, "pt-BR": ptBR };
