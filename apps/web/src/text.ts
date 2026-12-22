const en = {
  accessEndsAt: (names: string, hour: string) =>
    `Sees only ${names}. Access ends at ${hour}.`,
  accessOver: "The access time is over",
  accessOverHint:
    "The notes left this screen. Once there is a connection, you can ask for access again.",
  goOn: "Continue",
  goOnHint: "What you write shows up at work.",
  goOnIn: (name: string) => `Go on with this note in ${name}?`,
  movedTo: (name: string) => `Now in ${name}`,
  privateNote: "Private note",
  showsIn: (seconds: number) => `Shows up at work in ${seconds} s`,
  showsSoon: "Shows up at work in 5 seconds.",
  leavingWork: "Pending. Work can still see it",
  stillPersonal: "Still on personal devices only",
  willShow: "Will show up at work",
  undo: "Undo",
  accessHours: { 8: "8 hours", 720: "30 days", 2160: "90 days" },
  chooseCollection: "Choose at least one Collection.",
  collection: "Collection",
  collectionName: "Name, such as Work",
  create: "Create",
  createCollectionFirst:
    "To let it in, first create a Collection where a note is kept.",
  destination: "Destination",
  inbox: "Inbox",
  keepIn: "Keep in",
  newCollection: "New Collection",
  nowVisible: (count: number, names: string, until: string) =>
    `${count === 1 ? "1 note" : `${count} notes`} in ${names}, and the next ones, will be visible until ${until}.`,
  onlyPersonal: "Personal devices only",
  seesOnly: (names: string, until: string) =>
    `Sees only ${names}, until ${until}`,
  tomorrow: "tomorrow",
  visibleAtWork: "Visible at work",
  whatItSees: "What it can see",
  howLong: "For how long",
  accessAllowed: "Access allowed",
  accessEnded: "Access ended",
  accessRefused: "Request refused",
  addBrowserHint:
    "To add another, open Pingo there and sign in with the same Google account. The request shows up here.",
  allow: "Allow access",
  backToNotes: "Back to notes",
  backToReading: "Back to reading",
  body: "Note text",
  bodyHint: "What do you want to keep?",
  browserOn: (name: string, system: string) => `${name} on ${system}`,
  browsers: "Browsers",
  browsersFailed:
    "The list did not arrive. It comes back by itself with the connection.",
  cancel: "Cancel",
  close: "Back to the text",
  connectedNow: "Connected now",
  connecting: "Connecting…",
  copied: "Text copied",
  copyFailed:
    "Your browser did not let Pingo copy. The text is selected so you can copy it.",
  copyMine: "Copy my text",
  copyText: "Copy text",
  decideLater: "Decide later",
  deviceFailed:
    "This device could not keep your text. It is only in this window until it is sent.",
  done: "Done",
  edit: "Edit",
  emptyListHint: "What you write shows up here.",
  emptyGrid: "Your notes show up here",
  emptyGridHint: (address: string) =>
    `Open ${address} on your phone, sign in with the same Google account and write the first one. It gets here by itself.`,
  emptyGridHere: "To write on this computer:",
  emptyGridWork: (names: string) =>
    `What you keep in ${names} on your phone gets here by itself.`,
  emptyNote: "Empty note",
  endAccess: "End access",
  endAccessOf: (name: string) => `End access: ${name}`,
  endOneHint:
    "Your notes leave that browser as soon as it has a connection. Anything written there and not sent yet is erased too.",
  endOneTitle: (name: string, personal: boolean) =>
    `End ${personal ? "full" : "work"} access for ${name}?`,
  endOthers: "End all the others",
  endOthersHint:
    "Only this browser keeps access. Your notes leave the others as soon as they have a connection, and anything written there and not sent yet is erased too.",
  endOthersTitle: "End access for all the others?",
  failed: "That did not work. Check your connection and try again.",
  fullAccess: "Full access",
  keptHere: "What you wrote is kept on this device.",
  keptNote: "Note kept",
  lastBrowser:
    "This is your only browser with access. It keeps that access, so come back through it. If its data is erased, only your recovery code brings your notes back.",
  lastBrowserUnknown:
    "Pingo could not check whether another browser has access. Have your recovery code at hand.",
  lastUsed: (day: string, hour: string) => `Last used: ${day}, ${hour}`,
  menu: "Pingo, menu",
  newBrowser: (name: string, hour: string) => `New browser: ${name}, ${hour}`,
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
  pending: "Pending",
  pendingOffline: "Pending. Offline",
  pendingSignIn: "Pending. Sign in again",
  pendingNotes: (count: number) =>
    count === 1 ? "1 pending note" : `${count} pending notes`,
  reading: "Open note",
  reconnecting: "Reconnecting…",
  refuse: "Refuse",
  refusedNotFound:
    "This note is no longer available. Your text is only in this window.",
  refusedStale:
    "This note changed on another device. Your text was not saved and is only in this window.",
  refusedTooLong:
    "This text is over the limit of 500 KB, or 200 characters in the title. It is only in this window until you shorten it.",
  requestAll: "Access to all your notes",
  requestEffect: "It will see all your notes and keep access until you end it.",
  requestFrom: (name: string, number: string) => `${name}, number ${number}`,
  requestGone: "That request is no longer open",
  requestNumber: "This number should be on the other browser's screen",
  requestSome: "Access only to the Collections you choose",
  requestTitle: "A browser wants in",
  retrying: "Not saved yet. Trying again…",
  saved: "Saved",
  saving: "Saving…",
  search: "Search",
  searchClose: "Close",
  searchField: "Title or text",
  searchFirst: (count: number) =>
    `The ${count} newest. Type more to find the others.`,
  searchNotes: "Search notes",
  searchNothing: (query: string) => `Nothing with “${query}”`,
  searchNothingHint: "Try a word from the middle of the text.",
  searchOnly: (names: string) => `This browser only searches ${names}.`,
  searchOpen: "Open note",
  searchRecent: "Recent",
  searchResults: (count: number) =>
    count === 1 ? "1 result" : `${count} results`,
  signedOut: "You need to sign in again.",
  signedOutList: "Your other notes come back when you sign in.",
  signOut: "Sign out",
  signOutChecking: "Checking what is still to be sent…",
  signOutHint:
    "Your notes leave this browser. To come back, sign in with Google.",
  signOutTitle: "Sign out of Pingo?",
  stay: "Stay",
  thisBrowser: "This browser",
  title: "Optional title",
  today: "Today",
  tryAgain: "Try again",
  unknownBrowser: "Unknown browser",
  unsentKept: (count: number) =>
    count === 1
      ? "1 note was not sent yet. It stays on this device until you sign in here again."
      : `${count} notes were not sent yet. They stay on this device until you sign in here again.`,
  unsentLost: (count: number) =>
    count === 1
      ? "1 note was not sent yet and is only in this window. Signing out loses it."
      : `${count} notes were not sent yet and are only in this window. Signing out loses them.`,
  useSaved: "Discard mine and show the saved one",
  writing: "Write note",
  yesterday: "Yesterday",
};

type Catalog = typeof en;

const ptBR: Catalog = {
  accessEndsAt: (names, hour) => `Vê só ${names}. O acesso acaba às ${hour}.`,
  accessOver: "O prazo de acesso acabou",
  accessOverHint:
    "As notas saíram desta tela. Quando houver conexão, você pode pedir acesso de novo.",
  goOn: "Continuar",
  goOnHint: "O que você escrever aparece no trabalho.",
  goOnIn: (name) => `Continuar nesta nota de ${name}?`,
  movedTo: (name) => `Agora em ${name}`,
  privateNote: "Nota privada",
  showsIn: (seconds) => `Aparece no trabalho em ${seconds} s`,
  showsSoon: "Aparece no trabalho em 5 segundos.",
  leavingWork: "Pendente. O trabalho ainda pode ver",
  stillPersonal: "Ainda só nos aparelhos pessoais",
  willShow: "Vai aparecer no trabalho",
  undo: "Desfazer",
  accessHours: { 8: "8 horas", 720: "30 dias", 2160: "90 dias" },
  chooseCollection: "Escolha ao menos uma coleção.",
  collection: "Coleção",
  collectionName: "Nome, como Trabalho",
  create: "Criar",
  createCollectionFirst:
    "Para permitir, crie antes uma coleção no destino de uma nota.",
  destination: "Destino",
  inbox: "Inbox",
  keepIn: "Guardar em",
  newCollection: "Nova coleção",
  nowVisible: (count, names, until) =>
    `${count === 1 ? "1 nota" : `${count} notas`} de ${names} e as próximas ficam visíveis até ${until}.`,
  onlyPersonal: "Só aparelhos pessoais",
  seesOnly: (names, until) => `Vê só ${names}, até ${until}`,
  tomorrow: "amanhã",
  visibleAtWork: "Visível no trabalho",
  whatItSees: "O que ele pode ver",
  howLong: "Por quanto tempo",
  accessAllowed: "Acesso permitido",
  accessEnded: "Acesso encerrado",
  accessRefused: "Pedido recusado",
  addBrowserHint:
    "Para adicionar outro, abra o Pingo nele e entre com a mesma conta Google. O pedido aparece aqui.",
  allow: "Permitir acesso",
  backToNotes: "Voltar às notas",
  backToReading: "Voltar à leitura",
  body: "Texto da nota",
  bodyHint: "O que você quer guardar?",
  browserOn: (name, system) => `${name} no ${system}`,
  browsers: "Navegadores",
  browsersFailed: "A lista não chegou. Ela volta sozinha com a conexão.",
  cancel: "Cancelar",
  close: "Voltar ao texto",
  connectedNow: "Conectado agora",
  connecting: "Conectando…",
  copied: "Texto copiado",
  copyFailed:
    "O navegador não deixou o Pingo copiar. O texto está selecionado para você copiar.",
  copyMine: "Copiar meu texto",
  copyText: "Copiar texto",
  decideLater: "Decidir depois",
  deviceFailed:
    "Este aparelho não conseguiu guardar o texto. Ele está só nesta janela até ser enviado.",
  done: "Concluir",
  edit: "Editar",
  emptyListHint: "O que você guardar aparece aqui.",
  emptyGrid: "Suas notas aparecem aqui",
  emptyGridHint: (address) =>
    `Abra ${address} no celular, entre com a mesma conta Google e escreva a primeira. Ela chega aqui sozinha.`,
  emptyGridHere: "Para escrever neste computador:",
  emptyGridWork: (names) =>
    `O que você guardar em ${names} no celular chega aqui sozinho.`,
  emptyNote: "Nota vazia",
  endAccess: "Encerrar acesso",
  endAccessOf: (name) => `Encerrar acesso: ${name}`,
  endOneHint:
    "Suas notas saem de lá assim que ele tiver conexão. O que foi escrito nele e ainda não foi enviado também é apagado.",
  endOneTitle: (name, personal) =>
    `Encerrar o acesso ${personal ? "completo" : "de trabalho"} de ${name}?`,
  endOthers: "Encerrar todos os outros",
  endOthersHint:
    "Só este navegador continua com acesso. Suas notas saem dos outros assim que eles tiverem conexão, e o que foi escrito neles e ainda não foi enviado também é apagado.",
  endOthersTitle: "Encerrar o acesso de todos os outros?",
  failed: "Não deu certo. Confira sua conexão e tente de novo.",
  fullAccess: "Acesso completo",
  keptHere: "O que você escreveu está guardado neste aparelho.",
  keptNote: "Nota guardada",
  lastBrowser:
    "Este é seu único navegador com acesso. Ele mantém o acesso, então volte por ele. Se os dados dele forem apagados, só o código de recuperação devolve suas notas.",
  lastBrowserUnknown:
    "Não deu para conferir se outro navegador tem acesso. Tenha seu código de recuperação à mão.",
  lastUsed: (day, hour) => `Último uso: ${day}, ${hour}`,
  menu: "Pingo, menu",
  newBrowser: (name, hour) => `Novo navegador: ${name}, ${hour}`,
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
  pending: "Pendente",
  pendingOffline: "Pendente. Sem conexão",
  pendingSignIn: "Pendente. Entre de novo",
  pendingNotes: (count) =>
    count === 1 ? "1 nota pendente" : `${count} notas pendentes`,
  reading: "Nota aberta",
  reconnecting: "Reconectando…",
  refuse: "Recusar",
  refusedNotFound:
    "Esta nota não está mais disponível. Seu texto está só nesta janela.",
  refusedStale:
    "Esta nota mudou em outro aparelho. Seu texto não foi salvo e está só nesta janela.",
  refusedTooLong:
    "O texto passou do limite de 500 KB, ou de 200 caracteres no título. Ele fica só nesta janela até você encurtar.",
  requestAll: "Acesso a todas as suas notas",
  requestEffect:
    "Ele vai ver todas as suas notas e manter o acesso até você encerrar.",
  requestFrom: (name, number) => `${name}, número ${number}`,
  requestGone: "Esse pedido não está mais aberto",
  requestNumber: "Este número deve aparecer na tela do outro navegador",
  requestSome: "Acesso só às coleções que você escolher",
  requestTitle: "Um navegador quer entrar",
  retrying: "Ainda não salvo. Tentando de novo…",
  saved: "Salvo",
  saving: "Salvando…",
  search: "Buscar",
  searchClose: "Fechar",
  searchField: "Título ou texto",
  searchFirst: (count) =>
    `As ${count} mais recentes. Escreva mais para achar as outras.`,
  searchNotes: "Buscar notas",
  searchNothing: (query) => `Nada com “${query}”`,
  searchNothingHint: "Tente uma palavra do meio do texto.",
  searchOnly: (names) => `Este navegador busca só em ${names}.`,
  searchOpen: "Abrir nota",
  searchRecent: "Recentes",
  searchResults: (count) =>
    count === 1 ? "1 resultado" : `${count} resultados`,
  signedOut: "É preciso entrar de novo.",
  signedOutList: "Suas outras notas voltam quando você entrar.",
  signOut: "Sair",
  signOutChecking: "Conferindo o que falta enviar…",
  signOutHint:
    "Suas notas saem deste navegador. Para voltar, entre com o Google.",
  signOutTitle: "Sair do Pingo?",
  stay: "Ficar",
  thisBrowser: "Este navegador",
  title: "Título opcional",
  today: "Hoje",
  tryAgain: "Tentar de novo",
  unknownBrowser: "Navegador desconhecido",
  unsentKept: (count) =>
    count === 1
      ? "1 nota ainda não foi enviada. Ela fica neste aparelho até você entrar aqui de novo."
      : `${count} notas ainda não foram enviadas. Elas ficam neste aparelho até você entrar aqui de novo.`,
  unsentLost: (count) =>
    count === 1
      ? "1 nota ainda não foi enviada e está só nesta janela. Sair apaga essa nota."
      : `${count} notas ainda não foram enviadas e estão só nesta janela. Sair apaga essas notas.`,
  useSaved: "Descartar o meu e ver o salvo",
  writing: "Escrever nota",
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

const DAY_MILLIS = 24 * 60 * 60 * 1000;
const dayAndMonth = new Intl.DateTimeFormat(language, {
  day: "numeric",
  month: "long",
});

/** A moment to come: the time if it is within a day, or the day. */
export const untilOf = (moment: number) => {
  if (moment - Date.now() > DAY_MILLIS) {
    return dayAndMonth.format(moment);
  }
  const today = new Date(moment).toDateString() === new Date().toDateString();
  return today ? timeOf(moment) : `${text.tomorrow}, ${timeOf(moment)}`;
};

const shortDate = new Intl.DateTimeFormat(language, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** A past moment in few words: the time of today, or the day. */
export const whenOf = (moment: number) => {
  const day = dayOf(moment);
  if (day === text.today) {
    return timeOf(moment);
  }
  return day === text.yesterday ? day : shortDate.format(moment);
};

const list = new Intl.ListFormat(language);

/** Several names in one phrase. */
export const listOf = (names: readonly string[]) => list.format(names);
