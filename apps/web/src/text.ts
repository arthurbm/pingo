const en = {
  backToNotes: "Back to notes",
  backToReading: "Back to reading",
  body: "Note text",
  bodyHint: "What do you want to keep?",
  close: "Back to the text",
  connecting: "Connecting…",
  copied: "Text copied",
  copyFailed:
    "Your browser did not let Pingo copy. The text is selected so you can copy it.",
  copyMine: "Copy my text",
  copyText: "Copy text",
  deviceFailed:
    "This device could not keep your text. It is only in this window until it is sent.",
  done: "Done",
  edit: "Edit",
  emptyListHint: "What you write shows up here.",
  emptyNote: "Empty note",
  keptHere: "What you wrote is kept on this device.",
  keptNote: "Note kept",
  newNote: "New note",
  newNotes: (count: number) =>
    count === 1 ? "1 new note" : `${count} new notes`,
  noNotes: "No notes yet",
  noteCount: (count: number) => (count === 1 ? "1 note" : `${count} notes`),
  notes: "Notes",
  notFound: "This page does not exist.",
  noteNotFound: "This note is not here.",
  notSaved: "Not saved",
  offline: "Offline.",
  offlineList: "Your other notes come back with the connection.",
  onlyHere: "What you wrote is only in this window.",
  openEditor: "Write a note",
  pending: "Pending",
  pendingOffline: "Pending. Offline",
  pendingSignIn: "Pending. Sign in again",
  pendingNotes: (count: number) =>
    count === 1 ? "1 pending note" : `${count} pending notes`,
  reconnecting: "Reconnecting…",
  refusedNotFound:
    "This note is no longer available. Your text is only in this window.",
  refusedStale:
    "This note changed on another device. Your text was not saved and is only in this window.",
  refusedTooLong:
    "This text is over the limit of 500 KB, or 200 characters in the title. It is only in this window until you shorten it.",
  retrying: "Not saved yet. Trying again…",
  saved: "Saved",
  saving: "Saving…",
  signedOut: "You need to sign in again.",
  signedOutList: "Your other notes come back when you sign in.",
  title: "Optional title",
  today: "Today",
  tryAgain: "Try again",
  useSaved: "Discard mine and show the saved one",
  yesterday: "Yesterday",
};

type Catalog = typeof en;

const ptBR: Catalog = {
  backToNotes: "Voltar às notas",
  backToReading: "Voltar à leitura",
  body: "Texto da nota",
  bodyHint: "O que você quer guardar?",
  close: "Voltar ao texto",
  connecting: "Conectando…",
  copied: "Texto copiado",
  copyFailed:
    "O navegador não deixou o Pingo copiar. O texto está selecionado para você copiar.",
  copyMine: "Copiar meu texto",
  copyText: "Copiar texto",
  deviceFailed:
    "Este aparelho não conseguiu guardar o texto. Ele está só nesta janela até ser enviado.",
  done: "Concluir",
  edit: "Editar",
  emptyListHint: "O que você guardar aparece aqui.",
  emptyNote: "Nota vazia",
  keptHere: "O que você escreveu está guardado neste aparelho.",
  keptNote: "Nota guardada",
  newNote: "Nova nota",
  newNotes: (count) => (count === 1 ? "1 nota nova" : `${count} notas novas`),
  noNotes: "Nenhuma nota aqui",
  noteCount: (count) => (count === 1 ? "1 nota" : `${count} notas`),
  notes: "Notas",
  notFound: "Esta página não existe.",
  noteNotFound: "Esta nota não está aqui.",
  notSaved: "Não salva",
  offline: "Sem conexão.",
  offlineList: "Suas outras notas voltam com a conexão.",
  onlyHere: "O que você escreveu está só nesta janela.",
  openEditor: "Escrever uma nota",
  pending: "Pendente",
  pendingOffline: "Pendente. Sem conexão",
  pendingSignIn: "Pendente. Entre de novo",
  pendingNotes: (count) =>
    count === 1 ? "1 nota pendente" : `${count} notas pendentes`,
  reconnecting: "Reconectando…",
  refusedNotFound:
    "Esta nota não está mais disponível. Seu texto está só nesta janela.",
  refusedStale:
    "Esta nota mudou em outro aparelho. Seu texto não foi salvo e está só nesta janela.",
  refusedTooLong:
    "O texto passou do limite de 500 KB, ou de 200 caracteres no título. Ele fica só nesta janela até você encurtar.",
  retrying: "Ainda não salvo. Tentando de novo…",
  saved: "Salvo",
  saving: "Salvando…",
  signedOut: "É preciso entrar de novo.",
  signedOutList: "Suas outras notas voltam quando você entrar.",
  title: "Título opcional",
  today: "Hoje",
  tryAgain: "Tentar de novo",
  useSaved: "Descartar o meu e ver o salvo",
  yesterday: "Ontem",
};

const PORTUGUESE = /^pt\b/iu;
const SUPPORTED = /^(?:pt|en)\b/iu;

const preferred =
  navigator.languages.find((tag) => SUPPORTED.test(tag)) ?? "en";

/** The interface language, from the device's preferences. */
export const language = PORTUGUESE.test(preferred) ? "pt-BR" : "en";

/** Every interface text, in the device's language. User text never goes here. */
export const text: Catalog = language === "pt-BR" ? ptBR : en;

const time = new Intl.DateTimeFormat(language, {
  hour: "2-digit",
  minute: "2-digit",
});
const date = new Intl.DateTimeFormat(language, { dateStyle: "long" });

/** The time of day of a moment in milliseconds. */
export const timeOf = (moment: number) => time.format(moment);

/** The day of a moment, in words when it is close. */
export const dayOf = (moment: number) => {
  const day = new Date(moment).toDateString();
  const yesterday = new Date();
  if (day === yesterday.toDateString()) {
    return text.today;
  }
  yesterday.setDate(yesterday.getDate() - 1);
  return day === yesterday.toDateString()
    ? text.yesterday
    : date.format(moment);
};
