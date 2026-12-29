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
          "Pingo opens ready to write on a phone and shows your notes on a computer. What you write saves itself and shows up on your phone and your computer within moments, ready to copy exactly as you typed it.",
        ],
      },
      {
        heading: "Open to anyone",
        paragraphs: [
          "All it takes is a Google account. Pingo is free and small, made by one person.",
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
    lead: "Last changed on December 27, 2026.",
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
          "The notes, Collections and Labels you write, and when you changed them. With each note, random codes of its last changes and of the browsers that made them, so that a change sent twice counts once.",
          "Your email address and your Google account identifier, which Google sends when you sign in. Pingo uses them only to recognize you. Your name and your picture are not kept.",
          "Each browser with access: a random identifier, a name such as Chrome on Windows and when it was last used. For a work computer, also which Collections it may see and until when. A work computer that asks for access is remembered for about a day.",
          "How many attempts came from a network, to limit abuse. The IP address itself is not stored, only a code made from it with a secret, and the count is good for a day at most.",
          "Your own devices keep a copy of your active notes, so that they open at once and without a connection, and of what was not sent yet. The archive and Trash stay out of it. Signing out removes the copy, and leaves only what was not sent, for you. A work computer keeps none.",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "Pingo uses cookies only to sign you in and to recognize a browser with access. There are no analytics or advertising cookies.",
        ],
      },
      {
        heading: "Visits to the home page",
        paragraphs: [
          "On pingonotes.com, the page that presents Pingo, Cloudflare counts visits: the page, the site you came from, your country, your type of device, system and browser, and how fast the page loaded. It does so without cookies and without identifying you, and what you type there is not sent. The app, where your notes are, has no such counter.",
        ],
      },
      {
        heading: "Who else is involved",
        paragraphs: [
          "Pingo runs on Cloudflare, which stores the data and keeps short-lived technical logs of requests. Google confirms who you are when you sign in and does not receive your notes.",
        ],
      },
      {
        heading: "Deleting a note",
        paragraphs: [
          "A deleted note stays in Trash for 30 days, where you can restore it or erase it right away. After that it is erased, even if you do not open Pingo.",
          "Of an erased note, only its random identifier remains, with the date it was erased and the random codes of its last changes. Nothing of what you wrote is among them. They stop a device that was offline from bringing the note back, and go away with your account. A Label that the note had stays in your list of Labels until you delete it.",
        ],
      },
      {
        heading: "Deleting your account",
        paragraphs: [
          "You can delete your account from any device of yours: open the menu on Pingo's face, then Settings, and choose “Delete account”. Your notes, your Collections, your Labels, the access of every device and work computer, your email address and your Google account identifier are erased, and you cannot bring them back.",
          "A device that is offline erases its own copy when it connects again. To tell it so, Pingo keeps the random identifiers of those browsers, with nothing that says whose they were, for up to 400 days.",
        ],
      },
      {
        heading: "Backups",
        paragraphs: [
          "Whatever was erased, a note or the whole account, may remain recoverable by the operator in the platform's backups for up to 30 days.",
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
          "Anyone with a Google account can use Pingo, while there is room for new accounts. Your account is yours alone, so do not share it.",
          "Do not use Pingo to break the law, harm others or disturb the service.",
          "There are limits on how much one person can store and send, far above what writing takes. If you reach one, Pingo says so and your text stays on your device.",
        ],
      },
      {
        heading: "Your notes are yours",
        paragraphs: [
          "You keep every right over what you write. Pingo only stores it and shows it on your devices and on the work computers you let in.",
          "You can delete your account, with everything in it, whenever you want.",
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
          "No celular, o Pingo abre pronto para escrever. No computador, abre nas suas notas. O que você escreve se salva sozinho e aparece no celular e no computador em instantes, pronto para copiar exatamente como você digitou.",
        ],
      },
      {
        heading: "Aberto a qualquer pessoa",
        paragraphs: [
          "Basta uma conta Google. O Pingo é gratuito e pequeno, feito por uma pessoa só.",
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
    lead: "Última mudança em 27 de dezembro de 2026.",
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
          "As notas, coleções e etiquetas que você escreve, e quando você mudou cada nota. Junto de cada nota, códigos aleatórios das últimas mudanças dela e dos navegadores que as fizeram, para que uma mudança enviada duas vezes conte uma vez só.",
          "Seu e-mail e o identificador da sua conta Google, que o Google envia quando você entra. O Pingo usa os dois só para reconhecer você. Seu nome e sua foto não ficam guardados.",
          "Cada navegador com acesso: um identificador aleatório, um nome como Chrome no Windows e quando ele foi usado pela última vez. De um computador do trabalho, também quais coleções ele pode ver e até quando. O pedido de um computador do trabalho fica guardado por cerca de um dia.",
          "Quantas tentativas vieram de uma rede, para limitar abusos. O endereço IP não é guardado, só um código feito a partir dele com um segredo, e a contagem vale por no máximo um dia.",
          "Seus próprios aparelhos guardam uma cópia das suas notas ativas, para que elas abram na hora e sem conexão, e do que ainda não foi enviado. O arquivo e a Lixeira ficam de fora. Sair do Pingo remove a cópia e deixa só o que não foi enviado, para você. Um computador do trabalho não guarda nenhuma.",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "O Pingo usa cookies só para você entrar e para reconhecer um navegador com acesso. Não há cookies de análise nem de publicidade.",
        ],
      },
      {
        heading: "Visitas à página inicial",
        paragraphs: [
          "Em pingonotes.com, a página que apresenta o Pingo, a Cloudflare conta as visitas: a página, o site de onde você veio, seu país, o tipo do seu aparelho, sistema e navegador e a rapidez com que a página abriu. Ela faz isso sem cookies e sem identificar você, e o que você escreve ali não é enviado. O app, onde ficam suas notas, não tem esse contador.",
        ],
      },
      {
        heading: "Quem mais participa",
        paragraphs: [
          "O Pingo roda na Cloudflare, que armazena os dados e mantém registros técnicos dos pedidos por pouco tempo. O Google confirma quem você é quando você entra e não recebe suas notas.",
        ],
      },
      {
        heading: "Apagar uma nota",
        paragraphs: [
          "Uma nota excluída fica 30 dias na Lixeira, onde você pode restaurar ou apagar a nota na hora. Depois disso ela é apagada, mesmo que você não abra o Pingo.",
          "De uma nota apagada resta só o identificador aleatório dela, com a data em que foi apagada e os códigos aleatórios das últimas mudanças. Nada do que você escreveu está ali. Eles impedem que um aparelho que estava sem conexão traga a nota de volta, e somem junto com a sua conta. Uma etiqueta que a nota tinha continua na sua lista de etiquetas até você apagar essa etiqueta.",
        ],
      },
      {
        heading: "Apagar sua conta",
        paragraphs: [
          "Você pode apagar sua conta em qualquer aparelho seu: abra o menu no rosto do Pingo, vá em Ajustes e escolha “Apagar conta”. Suas notas, suas coleções, suas etiquetas, o acesso de todos os aparelhos e computadores do trabalho, seu e-mail e o identificador da sua conta Google são apagados, e você não consegue trazer isso de volta.",
          "Um aparelho sem conexão apaga a cópia dele quando se conectar de novo. Para avisar esse aparelho, o Pingo mantém os identificadores aleatórios desses navegadores, sem nada que diga de quem eram, por até 400 dias.",
        ],
      },
      {
        heading: "Cópias de segurança",
        paragraphs: [
          "O que foi apagado, uma nota ou a conta inteira, pode continuar recuperável por quem opera o Pingo, nas cópias de segurança da plataforma, por até 30 dias.",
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
          "Qualquer pessoa com uma conta Google pode usar o Pingo, enquanto houver lugar para contas novas. Sua conta é só sua, então não a compartilhe.",
          "Não use o Pingo para violar a lei, prejudicar outras pessoas ou atrapalhar o serviço.",
          "Há limites para quanto uma pessoa pode guardar e enviar, muito acima do que escrever exige. Se você chegar a um deles, o Pingo avisa e seu texto fica no seu aparelho.",
        ],
      },
      {
        heading: "Suas notas são suas",
        paragraphs: [
          "Você mantém todos os direitos sobre o que escreve. O Pingo só guarda e mostra nos seus aparelhos e nos computadores do trabalho que você liberar.",
          "Você pode apagar sua conta, com tudo o que há nela, quando quiser.",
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
