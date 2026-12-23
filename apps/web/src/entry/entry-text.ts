import { language } from "#text";

const en = {
  busyHint:
    "Too many requests came from this network or this account. Nothing was lost. Wait a minute and try again.",
  busyTitle: "Pingo took a short break",
  crowdedHint:
    "Many people opened an account from this network today. Try again tomorrow, or from another network, such as your phone's.",
  crowdedTitle: "Not from this network today",
  deletedHint:
    "Your notes were erased from here, and leave your other devices as they connect. Signing in again starts a new, empty Pingo.",
  deletedTitle: "Your account was deleted",
  fullHint:
    "There is no room for new accounts right now, and nothing was created for this one. Whoever already has a Pingo signs in as usual. Try again another day.",
  fullTitle: "Pingo is full for now",
  unverifiedHint:
    "Confirm the address in your Google account, then sign in again. Nothing was created for it.",
  unverifiedTitle: "Google has not verified this email",
  allowingHint:
    "Sign in on this phone and the computer's request opens right after.",
  allowingTitle: "Sign in to let the computer in",
  anotherAccount: "Use another account",
  askAgain: "Show another code",
  atWork: "Work computer",
  atWorkHint:
    "Shows a QR code for your phone. Only the Collections you pick there show up, and only for as long as you say.",
  back: "Back",
  code: "Code",
  endedHint:
    "Your notes were erased from here. If this device is yours, sign in again.",
  endedTitle: "This device's access was ended",
  failed: "That did not work. Check your connection and try again.",
  mine: "This device is mine",
  mineHint: "Opens every note you have, and stays open here.",
  number: "Number",
  privacy: "Privacy",
  qrCode: "QR code to scan with your phone",
  showCode: "Show the QR code",
  signIn: "Sign in with Google",
  signInAgain: "Sign in again",
  signInExpired: "Your sign-in expired.",
  signInFailedHint: "Google did not finish the sign-in. Nothing was changed.",
  signInFailedTitle: "You are not signed in yet",
  startHint:
    "The answer decides what shows up here. Any Google account will do.",
  startTitle: "Whose device is this?",
  terms: "Terms",
  tooMany: (wait: string) =>
    `Too many requests came from this network. Try again in ${wait}, or from another network, such as your phone's.`,
  tryAgain: "Try again",
  unreachableHint: "Check your connection and try again.",
  unreachableTitle: "Pingo could not be reached",
  workCheck: "Check that it shows this number",
  workEndedHint:
    "You ended it from one of your devices. To see notes here again, let this computer in once more.",
  workEndedTitle: "This computer's access was ended",
  workHint:
    "Nothing of yours shows up here before you allow it. The code works once, for 10 minutes.",
  workNoCamera: "Phone cannot scan it?",
  workNoCameraHint:
    "In the Pingo menu there, choose “Let a work computer in” and type",
  workOverHint: "To go on, let this computer in once more.",
  workOverTitle: "The access time is over",
  workRefusedHint: "If that was a mistake, show another code.",
  workRefusedTitle: "The request was refused",
  workScan: "Point your phone's camera here",
  workScanHint: "Pingo opens on it and asks what this computer may see.",
  workTitle: "Let this computer in with your phone",
  workUnansweredHint: "Nobody answered within 10 minutes.",
  workUnansweredTitle: "The code expired",
};

const ptBR: typeof en = {
  busyHint:
    "Chegaram pedidos demais desta rede ou desta conta. Nada se perdeu. Espere um minuto e tente de novo.",
  busyTitle: "O Pingo fez uma pausa curta",
  crowdedHint:
    "Muita gente abriu conta por esta rede hoje. Tente de novo amanhã ou por outra rede, como a do celular.",
  crowdedTitle: "Hoje não dá por esta rede",
  deletedHint:
    "Suas notas foram apagadas daqui e saem dos outros aparelhos quando eles se conectarem. Entrar de novo começa um Pingo novo e vazio.",
  deletedTitle: "Sua conta foi apagada",
  fullHint:
    "Não há lugar para contas novas agora, e nada foi criado para esta. Quem já tem um Pingo entra normalmente. Tente de novo outro dia.",
  fullTitle: "O Pingo está cheio por enquanto",
  unverifiedHint:
    "Confirme o endereço na sua conta Google e entre de novo. Nada foi criado para ela.",
  unverifiedTitle: "O Google não confirmou este e-mail",
  allowingHint:
    "Entre neste celular e o pedido do computador abre logo em seguida.",
  allowingTitle: "Entre para liberar o computador",
  anotherAccount: "Usar outra conta",
  askAgain: "Mostrar outro código",
  atWork: "Computador do trabalho",
  atWorkHint:
    "Mostra um QR code para o seu celular. Só aparecem as coleções que você escolher lá, e só pelo tempo que você disser.",
  back: "Voltar",
  code: "Código",
  endedHint:
    "Suas notas foram apagadas daqui. Se este aparelho é seu, entre de novo.",
  endedTitle: "O acesso deste aparelho foi encerrado",
  failed: "Não deu certo. Confira sua conexão e tente de novo.",
  mine: "Este aparelho é meu",
  mineHint: "Abre todas as suas notas e continua aberto aqui.",
  number: "Número",
  privacy: "Privacidade",
  qrCode: "QR code para ler com o celular",
  showCode: "Mostrar o QR code",
  signIn: "Entrar com o Google",
  signInAgain: "Entrar de novo",
  signInExpired: "Sua entrada expirou.",
  signInFailedHint: "O Google não concluiu a entrada. Nada mudou.",
  signInFailedTitle: "Você ainda não entrou",
  startHint:
    "A resposta decide o que aparece aqui. Qualquer conta Google serve.",
  startTitle: "De quem é este aparelho?",
  terms: "Termos",
  tooMany: (wait) =>
    `Chegaram pedidos demais desta rede. Tente de novo em ${wait} ou por outra rede, como a do celular.`,
  tryAgain: "Tentar de novo",
  unreachableHint: "Confira sua conexão e tente de novo.",
  unreachableTitle: "Não foi possível falar com o Pingo",
  workCheck: "Confira se lá aparece este número",
  workEndedHint:
    "Você encerrou em um aparelho seu. Para ver notas aqui de novo, libere este computador outra vez.",
  workEndedTitle: "O acesso deste computador foi encerrado",
  workHint:
    "Nada seu aparece aqui antes de você liberar. O código vale uma vez, por 10 minutos.",
  workNoCamera: "O celular não lê o código?",
  workNoCameraHint:
    "No menu do Pingo no celular, escolha “Liberar computador do trabalho” e digite",
  workOverHint: "Para continuar, libere este computador outra vez.",
  workOverTitle: "O prazo de acesso acabou",
  workRefusedHint: "Se foi engano, mostre outro código.",
  workRefusedTitle: "O pedido foi recusado",
  workScan: "Aponte a câmera do celular para cá",
  workScanHint: "O Pingo abre nele e pergunta o que este computador pode ver.",
  workTitle: "Libere este computador pelo celular",
  workUnansweredHint: "Ninguém respondeu em 10 minutos.",
  workUnansweredTitle: "O código expirou",
};

/** Every text of the entry screens, in the device's language. */
export const entryText = language === "pt-BR" ? ptBR : en;
