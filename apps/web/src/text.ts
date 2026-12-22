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
  done: "Done",
  edit: "Edit",
  emptyListHint: "What you write shows up here.",
  emptyNote: "Empty note",
  newNotes: (count: number) =>
    count === 1 ? "1 new note" : `${count} new notes`,
  noNotes: "No notes yet",
  noteCount: (count: number) => (count === 1 ? "1 note" : `${count} notes`),
  notes: "Notes",
  notFound: "This page does not exist.",
  noteNotFound: "This note is not here.",
  notSaved: "Not saved",
  openEditor: "Write a note",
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
  title: "Optional title",
  today: "Today",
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
  done: "Concluir",
  edit: "Editar",
  emptyListHint: "O que você guardar aparece aqui.",
  emptyNote: "Nota vazia",
  newNotes: (count) => (count === 1 ? "1 nota nova" : `${count} notas novas`),
  noNotes: "Nenhuma nota aqui",
  noteCount: (count) => (count === 1 ? "1 nota" : `${count} notas`),
  notes: "Notas",
  notFound: "Esta página não existe.",
  noteNotFound: "Esta nota não está aqui.",
  notSaved: "Não salva",
  openEditor: "Escrever uma nota",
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
  title: "Título opcional",
  today: "Hoje",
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
