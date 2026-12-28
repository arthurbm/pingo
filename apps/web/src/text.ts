const en = {
  exportCare: "Whoever opens the file can read your notes. Keep it safe.",
  exported: (count: number) =>
    count === 1
      ? "Done. The file has 1 note."
      : `Done. The file has ${count} notes.`,
  exportHint:
    "Downloads a ZIP file with all your notes, the archived ones too. Each note is a Markdown file with the text exactly as you wrote it. Titles, dates, Collections and labels are in the file pingo.json.",
  exporting: "Preparing the file…",
  exportMissed: (count: number) =>
    count === 1
      ? "1 note has text that did not leave this device yet, and that text is not in the file. Download again once it is sent."
      : `${count} notes have text that did not leave this device yet, and that text is not in the file. Download again once it is sent.`,
  exportNotes: "Export notes",
  exportNothing: "There are no notes to export yet.",
  exportNow: "Download",
  exportTrash: "Include Trash",
  exportWillMiss: (count: number) =>
    count === 1
      ? "1 note has text that did not leave this device yet. The file only has what was sent."
      : `${count} notes have text that did not leave this device yet. The file only has what was sent.`,
  archive: "Archive",
  archiveEmpty: "Nothing in the archive",
  archiveEmptyHint:
    "Archive a note to take it off the list. Search still finds it.",
  archiveHint:
    "These notes are off the list. Search still finds them, and whoever saw them at work still does.",
  archiveNote: "Archive",
  archived: "In the archive",
  backToArchive: "Back to the archive",
  createLabel: (name: string) => `Create “${name}”`,
  deleteLabel: "Delete label",
  deleteLabelHint:
    "Its notes stay where they are, without this label. This cannot be undone.",
  deleteLabelTitle: (name: string) => `Delete the label ${name}?`,
  editLabel: "Edit label",
  emptyLabel: (name: string) => `No notes with ${name}.`,
  labelDeleted: "Label deleted",
  labelField: "Find or create a label",
  labelGone: "This label was changed or deleted on another device.",
  labelName: "Label name",
  labelRenamed: "Label renamed",
  labelTaken: "Another label has this name.",
  labelTooLong: "A label has 40 characters at most.",
  labels: "Labels",
  labelsEmpty: "No labels yet",
  labelsEmptyHint: "Create one while you write, or from the menu of a note.",
  labelsFull: "You reached the limit of labels. Use one you have.",
  labelsHint:
    "Labels help you find notes. They never change who can see a note.",
  labelsMost: "A note has 20 labels at most.",
  labelsNone: "Write a name to create the first one.",
  labelsOf: (names: string) => `Labels: ${names}`,
  manageLabels: "Organize labels",
  moreActions: "More actions",
  movePin: (name: string) => `Move: ${name}`,
  movePinShort: "Drag to move",
  noteArchived: "Note archived",
  otherNotes: "Others",
  pinCancelled: (name: string) => `${name} stays where it was.`,
  pinDropped: (name: string, position: number, count: number) =>
    `${name} is now ${position} of ${count}.`,
  pinMoved: (position: number, count: number) => `${position} of ${count}`,
  pinNote: "Pin",
  pinPickedUp: (name: string, position: number, count: number) =>
    `${name}, ${position} of ${count}. Arrow keys move it, Enter drops it and Escape cancels.`,
  pinned: "Pinned",
  unarchive: "Take out of the archive",
  unarchiveOf: (name: string) => `Take out of the archive: ${name}`,
  unarchiveShort: "Bring back",
  unpinNote: "Unpin",
  browsersChecking: "Checking which work browsers see it…",
  browsersEnd: (names: string, count: number) =>
    count === 1
      ? `${names} sees nothing else, so its access ends.`
      : `${names} see nothing else, so their access ends.`,
  browsersLoseIt: (names: string, count: number) =>
    `${names} ${count === 1 ? "stops" : "stop"} seeing it at once.`,
  browsersUnknown:
    "Pingo could not check which work browsers see it. Check your connection.",
  collectionCreated: "Collection created",
  collectionDeleted: (count: number) =>
    count === 0
      ? "Collection deleted"
      : `Deleted. ${count === 1 ? "1 note" : `${count} notes`} back in the Inbox`,
  collectionGone: "This Collection was deleted on another device.",
  collectionNotes: (count: number) => {
    if (count === 0) {
      return "It has no notes.";
    }
    return count === 1
      ? "Its note is kept and goes to the Inbox."
      : `Its ${count} notes are kept and go to the Inbox.`;
  },
  collectionSaved: "Collection saved",
  collections: "Collections",
  collectionsAtLimit: "You reached the limit of Collections.",
  collectionsHint:
    "Each note is in one Collection or in the Inbox. Favorites come first when you choose.",
  color: "Color",
  colorNames: {
    blue: "Blue",
    green: "Green",
    olive: "Olive",
    pink: "Pink",
    violet: "Violet",
  },
  delete: "Delete",
  deleteCollection: "Delete Collection",
  deleteCollectionTitle: (name: string) => `Delete ${name}?`,
  editCollection: "Edit Collection",
  editOf: (name: string) => `Edit: ${name}`,
  favoriteOf: (name: string) => `Favorite: ${name}`,
  icon: "Icon",
  manageCollections: "Organize Collections",
  markFavorite: "Mark as favorite",
  nameNeeded: "Write a name.",
  nameTaken: "Another Collection has this name.",
  save: "Save",
  symbolNames: {
    book: "Book",
    briefcase: "Briefcase",
    bulb: "Bulb",
    cap: "Studies",
    cart: "Shopping",
    chat: "Conversation",
    code: "Code",
    globe: "Globe",
    heart: "Heart",
    house: "House",
    music: "Music",
    people: "People",
  },
  unmarkFavorite: "Remove from favorites",
  emptyCollection: (name: string) => `Nothing in ${name} yet.`,
  emptyInbox: "Nothing in the Inbox.",
  everything: "Everything",
  keptIn: (name: string | null) => `Note kept in ${name ?? "the Inbox"}`,
  more: "More",
  showEverything: "Show everything",
  showOnly: "Show only",
  backInArchive: "Note back in the archive",
  backInInbox: "Note back in the Inbox",
  backToTrash: "Back to Trash",
  bothKept: "Both versions were kept",
  bothKeptHint:
    "This note changed on another device. What you wrote here is now a private copy in the Inbox.",
  emptyTrash: "Empty Trash",
  erase: "Erase",
  eraseHint: "This cannot be undone.",
  eraseManyTitle: (count: number) =>
    count === 1 ? "Erase 1 note for good?" : `Erase ${count} notes for good?`,
  eraseOf: (name: string) => `Erase for good: ${name}`,
  eraseTitle: "Erase this note for good?",
  erasedForGood: (count: number) =>
    count === 1 ? "Note erased" : `${count} notes erased`,
  erasesOn: (day: string) => `Will be erased on ${day}`,
  erasesSoon: "Will be erased in less than a day",
  gotIt: "Got it",
  inTrash: "In Trash",
  moveToTrash: "Move to Trash",
  movedToTrash: "Note in Trash",
  noLongerHere: "This note is no longer here",
  noteBack: "Note back in place",
  openCopy: "Open my copy",
  openNote: "Open the note",
  openOther: "See the other version",
  restore: "Restore",
  restoreOf: (name: string) => `Restore: ${name}`,
  textKept: "Your text is a new note",
  textKeptHint:
    "The note was deleted on another device. What you wrote here is now a private note in the Inbox.",
  trash: "Trash",
  trashEditHint: "Whatever you write now becomes another note.",
  trashEmpty: "Trash is empty",
  trashEmptyHint: "The notes you delete stay here for 30 days.",
  trashHint: "Notes stay here for 30 days and then are erased.",
  collectionsFull:
    "You reached the limit of Collections. Keep this note in one you have.",
  deleteAccount: "Delete account",
  deleteAccountFailed:
    "Nothing was deleted. Check your connection and try again.",
  deleteAccountHint:
    "Every note and Collection is erased for good, and every device and work computer loses access. One that is offline erases its copy when it connects. To keep your notes, export them first.",
  deleteAccountSignIn:
    "Nothing was deleted. Sign in again with the account of these notes, then try once more.",
  deleteAccountSure: "I want to erase everything",
  deleteAccountTitle: "Delete your account?",
  limited: (wait: string) =>
    `Too many requests came from this network or this account. Pingo tries again in ${wait}.`,
  limitedBriefly: "Taking a short break",
  nothingDeleted: "Nothing was deleted.",
  pendingLimited: (wait: string) =>
    `Pending. Too many requests, it is sent in ${wait}`,
  tooMany: (wait: string) =>
    `Too many requests in a short time. Try again in ${wait}.`,
  refusedFull:
    "Your Pingo reached its limit of notes or of text. This text was not saved and is only here. Move old notes to Trash and then empty Trash. The text is sent by itself once there is room.",
  refusedPaused:
    "Your account saved too many times today, so Pingo took a break. This text is only here and is sent by itself, tomorrow at the latest. Copy it if you are going to close this window.",
  unsentDeleted: (count: number) =>
    count === 1
      ? "1 note was not sent yet and is only here. It is erased too."
      : `${count} notes were not sent yet and are only here. They are erased too.`,
  addBrowserHint:
    "To use another device of yours, open Pingo there and sign in with the same Google account.",
  allowCode: "The computer's code",
  allowCodeHint:
    "On the computer, open Pingo and choose “Work computer”. Then type the 8 digits it shows.",
  allowDone: "The computer is in",
  allowInFront: "Only allow a computer that is in front of you.",
  allowWork: "Let a work computer in",
  appearance: "Appearance",
  dropColor: "Pingo's color",
  dropNames: {
    cream: "Cream",
    guava: "Guava",
    mint: "Mint",
    orange: "Orange",
    sky: "Sky",
    sun: "Sun",
  },
  theme: "Theme",
  themeNames: { grafite: "Grafite", mel: "Mel" },
  arrivalFrom: (name: string, when: string) => `${name}. ${when}`,
  arrivalHint: (name: string, when: string) =>
    `${name} signed in with your Google account and sees all your notes. ${when}.`,
  arrivalMine: "Yes, it is mine",
  arrivalNotMine:
    "If it is not, end its access and take it off your Google account as well. Otherwise whoever has it can sign in again.",
  arrivalTitle: "A new device signed in",
  arrivalTitleAsk: "Is this device yours?",
  browsers: "Devices with access",
  /** On a computer that a phone just let in. */
  connectedHere: "Access allowed",
  continueAtEnd: "Continue at the end",
  continueOn: "Continue",
  createCollection: (name: string) => `Create the Collection ${name}`,
  createdCollections:
    "It only ever sees Collections, and you do not have one yet.",
  endOneHint:
    "Your notes leave it as soon as it has a connection. Anything written there and not sent yet is erased too.",
  endOneTitle: (name: string, personal: boolean) =>
    `End ${personal ? "full" : "work"} access for ${name}?`,
  endOthersHint:
    "Only this one keeps access. Your notes leave the others as soon as they have a connection, and anything written there and not sent yet is erased too.",
  googleDevices: "Devices in your Google account",
  lostDevice:
    "If you lost it, take it off your Google account as well. Otherwise whoever has it can sign in again.",
  requestGone: "This request is no longer valid",
  requestGoneHint:
    "It was answered already, or its 10 minutes passed. Show another code on the computer.",
  requestNotFound:
    "No request has this code. Check the digits, or show another code on the computer.",
  requestNumber: "The computer's screen should show this number",
  requestSignIn: "Sign in again to answer this request.",
  requestTitle: (name: string) => `Let ${name} in?`,
  signInAgain: "Sign in again",
  thisBrowser: "This device",
  workCollection: "Work",
  accessEndsAt: (names: string, hour: string) =>
    `Sees only ${names}. Access ends at ${hour}.`,
  accessOver: "The access time is over",
  accessOverHint:
    "The notes left this screen. Once there is a connection, you can ask for access again.",
  askAgain: "Ask for access again",
  askAgainHint:
    "With new access, the text is sent from here by itself. It opens in another tab, so that this one stays.",
  checkingAccess: "Checking the access of this computer…",
  chooseWhere: "Where should it go?",
  discard: "Discard text",
  discardHint: "It was not saved and is only in this window.",
  discardTitle: "Discard this text?",
  leftHint: "It is only in this window. Copy it before you close it.",
  leftTitle: (count: number) =>
    count === 1 ? "1 text was not sent" : `${count} texts were not sent`,
  nextNoteWaits: "The next note waits until this one is saved.",
  notSentText: "Text not saved",
  openText: "Open the text",
  preserved: "Your text was kept",
  preservedHint:
    "This note changed on another device, and here is its newest version. What you wrote was kept apart, on your personal devices.",
  refusedFullAtWork:
    "Your Pingo reached its limit of notes or of text. This text is only here and is sent by itself once there is room. Empty Trash on a personal device, or copy it.",
  restoreElsewhere: "Already in Trash. Restore it on a personal device",
  seenAtWork: "Seen at work and on your devices",
  signOutWorkHint:
    "Your notes leave this browser. To come back, ask for access with another QR code.",
  undecided: "Choose where it goes to save it",
  goOn: "Continue",
  goToEnd: "Go to the end",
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
  destination: "Destination",
  inbox: "Inbox",
  keepIn: "Keep in",
  newCollection: "New Collection",
  nowVisible: (count: number, names: string, until: string) =>
    count === 0
      ? `No note in ${names} yet. The next ones will be visible until ${until}.`
      : `${count === 1 ? "1 note" : `${count} notes`} in ${names}, and the next ones, will be visible until ${until}.`,
  copiedStays: "Text that was already copied cannot be taken back.",
  onlyPersonal: "Personal devices only",
  seesOnly: (names: string, until: string) =>
    `Sees only ${names}, until ${until}`,
  tomorrow: "tomorrow",
  visibleAtWork: "Visible at work",
  visibleOn: (browser: string, others: number) =>
    `Visible at work: ${browser}${others > 0 ? ` and ${others} more` : ""}`,
  whatItSees: "What it can see",
  howLong: "For how long",
  accessEnded: "Access ended",
  accessRefused: "Request refused",
  allow: "Allow access",
  backToNotes: "Back to notes",
  backToReading: "Back to reading",
  body: "Note text",
  bodyHint: "What do you want to keep?",
  browserOn: (name: string, system: string) => `${name} on ${system}`,
  browsersFailed:
    "The list did not arrive. It comes back by itself with the connection.",
  cancel: "Cancel",
  connectedNow: "Connected now",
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
  emptyGrid: "Your notes show up here",
  emptyGridHint: (address: string) =>
    `Open ${address} on your phone, sign in with the same Google account and write the first one. It gets here by itself.`,
  emptyGridOnPhone:
    "Tap + and write the first one. It gets to your other devices by itself.",
  emptyGridHere: "To write on this computer:",
  emptyGridWork: (names: string) =>
    `What you keep in ${names} on your phone gets here by itself.`,
  emptyNote: "Empty note",
  endAccess: "End access",
  endAccessOf: (name: string) => `End access: ${name}`,
  endOthers: "End all the others",
  endOthersTitle: "End access for all the others?",
  flyPingo: "Take Pingo for a ride",
  failed: "That did not work. Check your connection and try again.",
  /** Once in each browser. */
  firstDelivery: "Your first note from another device",
  fresh: "New",
  fullAccess: "Full access",
  keptHere: "What you wrote is kept on this device.",
  keptNotes: (count: number) =>
    count === 1 ? "Note kept" : `${count} notes kept`,
  lastUsed: (day: string, hour: string) => `Last used: ${day}, ${hour}`,
  menu: "Pingo, menu",
  newNote: "New note",
  newNotes: (count: number) =>
    count === 1 ? "1 new note" : `${count} new notes`,
  noteCount: (count: number) => (count === 1 ? "1 note" : `${count} notes`),
  notes: "Notes",
  notFound: "This page does not exist.",
  noteNotFound: "This note is not here.",
  notSaved: "Not saved",
  offline: "Offline.",
  offlineArchive: "The archive and Trash come back with the connection.",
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
  refusedLongText: (size: number, most: number) =>
    `The text has ${size} KB, and the limit is ${most} KB. Nothing was cut. To save it, shorten it or move a part to another note.`,
  refusedLongTitle: (size: number, most: number) =>
    `The title has ${size} characters, and the limit is ${most}. Nothing was cut. To save it, move a part to the text.`,
  retrying: "Not saved yet. Trying again…",
  saved: "Saved",
  saving: "Saving…",
  search: "Search",
  searchClose: "Close",
  searchField: "Title, text or label",
  searchFirst: (count: number) =>
    `The ${count} newest. Type more to find the others.`,
  searchFirstNear: (count: number) =>
    `The ${count} newest. Correct the word to find the others.`,
  searchNear: "With similar words",
  searchNotes: "Search notes",
  searchNothing: (query: string) => `Nothing with “${query}”`,
  searchNothingHint: "Try a word from the middle of the text.",
  searchOnlyNear: (query: string) =>
    `Nothing with “${query}”. With similar words:`,
  searchOnly: (names: string) => `This browser only searches ${names}.`,
  searchOpen: "Open note",
  searchRecent: "Recent",
  searchResults: (count: number) =>
    count === 1 ? "1 result" : `${count} results`,
  searchResultsNear: (count: number) => `${count} with similar words`,
  signedOut: "You need to sign in again.",
  signedOutList: "Your other notes come back when you sign in.",
  signOut: "Sign out",
  signOutChecking: "Checking what is still to be sent…",
  signOutHint:
    "Your notes leave this browser. To come back, sign in with Google.",
  signOutTitle: "Sign out of Pingo?",
  stay: "Stay",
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
  exportCare:
    "Quem abrir o arquivo consegue ler suas notas. Guarde em um lugar seguro.",
  exported: (count) =>
    count === 1
      ? "Pronto. O arquivo tem 1 nota."
      : `Pronto. O arquivo tem ${count} notas.`,
  exportHint:
    "Baixa um arquivo ZIP com todas as suas notas, inclusive as arquivadas. Cada nota é um arquivo Markdown com o texto exatamente como você escreveu. Títulos, datas, coleções e etiquetas ficam no arquivo pingo.json.",
  exporting: "Preparando o arquivo…",
  exportMissed: (count) =>
    count === 1
      ? "1 nota tem texto que ainda não saiu deste aparelho, e esse texto não está no arquivo. Baixe de novo quando ele for enviado."
      : `${count} notas têm texto que ainda não saiu deste aparelho, e esse texto não está no arquivo. Baixe de novo quando ele for enviado.`,
  exportNotes: "Exportar notas",
  exportNothing: "Ainda não há notas para exportar.",
  exportNow: "Baixar",
  exportTrash: "Incluir a Lixeira",
  exportWillMiss: (count) =>
    count === 1
      ? "1 nota tem texto que ainda não saiu deste aparelho. O arquivo só leva o que já foi enviado."
      : `${count} notas têm texto que ainda não saiu deste aparelho. O arquivo só leva o que já foi enviado.`,
  archive: "Arquivo",
  archiveEmpty: "Nada no arquivo",
  archiveEmptyHint:
    "Arquive uma nota para tirar da lista. A busca continua encontrando.",
  archiveHint:
    "Estas notas saíram da lista. A busca ainda encontra todas, e quem via no trabalho continua vendo.",
  archiveNote: "Arquivar",
  archived: "No arquivo",
  backToArchive: "Voltar ao arquivo",
  createLabel: (name) => `Criar “${name}”`,
  deleteLabel: "Excluir etiqueta",
  deleteLabelHint:
    "As notas ficam onde estão, só sem esta etiqueta. Não dá para desfazer.",
  deleteLabelTitle: (name) => `Excluir a etiqueta ${name}?`,
  editLabel: "Editar etiqueta",
  emptyLabel: (name) => `Nenhuma nota com ${name}.`,
  labelDeleted: "Etiqueta excluída",
  labelField: "Buscar ou criar etiqueta",
  labelGone: "Esta etiqueta foi mudada ou excluída em outro aparelho.",
  labelName: "Nome da etiqueta",
  labelRenamed: "Etiqueta renomeada",
  labelTaken: "Outra etiqueta já tem este nome.",
  labelTooLong: "Uma etiqueta pode ter até 40 caracteres.",
  labels: "Etiquetas",
  labelsEmpty: "Nenhuma etiqueta ainda",
  labelsEmptyHint: "Crie uma enquanto escreve ou pelo menu de uma nota.",
  labelsFull: "Você chegou ao limite de etiquetas. Use uma que já existe.",
  labelsHint:
    "Etiquetas ajudam a encontrar notas. Elas nunca mudam quem vê uma nota.",
  labelsMost: "Uma nota pode ter até 20 etiquetas.",
  labelsNone: "Escreva um nome para criar a primeira.",
  labelsOf: (names) => `Etiquetas: ${names}`,
  manageLabels: "Organizar etiquetas",
  moreActions: "Mais ações",
  movePin: (name) => `Mudar de lugar: ${name}`,
  movePinShort: "Arraste para mudar de lugar",
  noteArchived: "Nota arquivada",
  otherNotes: "Outras",
  pinCancelled: (name) => `${name} ficou onde estava.`,
  pinDropped: (name, position, count) =>
    `${name} agora é ${position} de ${count}.`,
  pinMoved: (position, count) => `${position} de ${count}`,
  pinNote: "Fixar",
  pinPickedUp: (name, position, count) =>
    `${name}, ${position} de ${count}. As setas movem, Enter solta e Esc cancela.`,
  pinned: "Fixadas",
  unarchive: "Tirar do arquivo",
  unarchiveOf: (name) => `Tirar do arquivo: ${name}`,
  unarchiveShort: "Trazer de volta",
  unpinNote: "Desafixar",
  browsersChecking: "Conferindo quais navegadores do trabalho veem…",
  browsersEnd: (names, count) =>
    count === 1
      ? `${names} não vê mais nada além dela, então o acesso dele acaba.`
      : `${names} não veem mais nada além dela, então o acesso deles acaba.`,
  browsersLoseIt: (names, count) =>
    `${names} ${count === 1 ? "deixa" : "deixam"} de ver esta coleção na hora.`,
  browsersUnknown:
    "Não deu para conferir quais navegadores do trabalho veem esta coleção. Confira sua conexão.",
  collectionCreated: "Coleção criada",
  collectionDeleted: (count) =>
    count === 0
      ? "Coleção excluída"
      : `Excluída. ${count === 1 ? "1 nota" : `${count} notas`} na Inbox`,
  collectionGone: "Esta coleção foi excluída em outro aparelho.",
  collectionNotes: (count) => {
    if (count === 0) {
      return "Ela não tem notas.";
    }
    return count === 1
      ? "A nota dela é mantida e vai para a Inbox."
      : `As ${count} notas dela são mantidas e vão para a Inbox.`;
  },
  collectionSaved: "Coleção salva",
  collections: "Coleções",
  collectionsAtLimit: "Você chegou ao limite de coleções.",
  collectionsHint:
    "Cada nota fica em uma coleção ou na Inbox. As favoritas aparecem primeiro na hora de escolher.",
  color: "Cor",
  colorNames: {
    blue: "Azul",
    green: "Verde",
    olive: "Oliva",
    pink: "Rosa",
    violet: "Violeta",
  },
  delete: "Excluir",
  deleteCollection: "Excluir coleção",
  deleteCollectionTitle: (name) => `Excluir ${name}?`,
  editCollection: "Editar coleção",
  editOf: (name) => `Editar: ${name}`,
  favoriteOf: (name) => `Favorita: ${name}`,
  icon: "Ícone",
  manageCollections: "Organizar coleções",
  markFavorite: "Marcar como favorita",
  nameNeeded: "Escreva um nome.",
  nameTaken: "Outra coleção já tem este nome.",
  save: "Salvar",
  symbolNames: {
    book: "Livro",
    briefcase: "Maleta",
    bulb: "Lâmpada",
    cap: "Estudos",
    cart: "Compras",
    chat: "Conversa",
    code: "Código",
    globe: "Globo",
    heart: "Coração",
    house: "Casa",
    music: "Música",
    people: "Pessoas",
  },
  unmarkFavorite: "Tirar das favoritas",
  emptyCollection: (name) => `Nada em ${name} ainda.`,
  emptyInbox: "Nada na Inbox.",
  everything: "Tudo",
  keptIn: (name) =>
    name === null ? "Nota guardada na Inbox" : `Nota guardada em ${name}`,
  more: "Mais",
  showEverything: "Mostrar tudo",
  showOnly: "Mostrar só",
  backInArchive: "Nota de volta no arquivo",
  backInInbox: "Nota de volta na Inbox",
  backToTrash: "Voltar à Lixeira",
  bothKept: "As duas versões foram guardadas",
  bothKeptHint:
    "Esta nota mudou em outro aparelho. O que você escreveu aqui virou uma cópia privada na Inbox.",
  emptyTrash: "Esvaziar Lixeira",
  erase: "Apagar",
  eraseHint: "Não dá para desfazer.",
  eraseManyTitle: (count) =>
    count === 1 ? "Apagar 1 nota de vez?" : `Apagar ${count} notas de vez?`,
  eraseOf: (name) => `Apagar de vez: ${name}`,
  eraseTitle: "Apagar esta nota de vez?",
  erasedForGood: (count) =>
    count === 1 ? "Nota apagada" : `${count} notas apagadas`,
  erasesOn: (day) => `Será apagada em ${day}`,
  erasesSoon: "Será apagada em menos de um dia",
  gotIt: "Entendi",
  inTrash: "Na Lixeira",
  moveToTrash: "Mover para a Lixeira",
  movedToTrash: "Nota na Lixeira",
  noLongerHere: "Esta nota não está mais aqui",
  noteBack: "Nota de volta ao lugar",
  openCopy: "Abrir minha cópia",
  openNote: "Abrir a nota",
  openOther: "Ver a outra versão",
  restore: "Restaurar",
  restoreOf: (name) => `Restaurar: ${name}`,
  textKept: "Seu texto virou outra nota",
  textKeptHint:
    "A nota foi excluída em outro aparelho. O que você escreveu aqui virou uma nota privada na Inbox.",
  trash: "Lixeira",
  trashEditHint: "O que você escrever agora vira outra nota.",
  trashEmpty: "A Lixeira está vazia",
  trashEmptyHint: "As notas que você excluir ficam aqui por 30 dias.",
  trashHint: "As notas ficam aqui por 30 dias e depois são apagadas.",
  collectionsFull:
    "Você chegou ao limite de coleções. Guarde esta nota em uma que já existe.",
  deleteAccount: "Apagar conta",
  deleteAccountFailed: "Nada foi apagado. Confira sua conexão e tente de novo.",
  deleteAccountHint:
    "Todas as notas e coleções são apagadas para sempre, e todos os aparelhos e computadores do trabalho perdem o acesso. Quem estiver sem conexão apaga a cópia dele quando se conectar. Para guardar suas notas, exporte antes.",
  deleteAccountSignIn:
    "Nada foi apagado. Entre de novo com a conta destas notas e tente outra vez.",
  deleteAccountSure: "Quero apagar tudo",
  deleteAccountTitle: "Apagar sua conta?",
  limited: (wait) =>
    `Chegaram pedidos demais desta rede ou desta conta. O Pingo tenta de novo em ${wait}.`,
  limitedBriefly: "Pausa curta",
  nothingDeleted: "Nada foi apagado.",
  pendingLimited: (wait) => `Pendente. Pedidos demais, envia em ${wait}`,
  tooMany: (wait) =>
    `Foram pedidos demais em pouco tempo. Tente de novo em ${wait}.`,
  refusedFull:
    "Seu Pingo chegou ao limite de notas ou de texto. Este texto não foi salvo e está só aqui. Mova notas antigas para a Lixeira e depois esvazie a Lixeira. O texto será enviado sozinho quando houver espaço.",
  refusedPaused:
    "Sua conta salvou vezes demais hoje, e o Pingo fez uma pausa. Este texto está só aqui e será enviado sozinho, no máximo amanhã. Copie se for fechar esta janela.",
  unsentDeleted: (count) =>
    count === 1
      ? "1 nota ainda não foi enviada e está só aqui. Ela também será apagada."
      : `${count} notas ainda não foram enviadas e estão só aqui. Elas também serão apagadas.`,
  addBrowserHint:
    "Para usar em outro aparelho seu, abra o Pingo nele e entre com a mesma conta Google.",
  allowCode: "Código do computador",
  allowCodeHint:
    "No computador, abra o Pingo e escolha “Computador do trabalho”. Depois digite os 8 números que aparecem lá.",
  allowDone: "Computador liberado",
  allowInFront: "Libere só um computador que está na sua frente.",
  allowWork: "Liberar computador do trabalho",
  appearance: "Aparência",
  dropColor: "Cor do Pingo",
  dropNames: {
    cream: "Creme",
    guava: "Goiaba",
    mint: "Menta",
    orange: "Laranja",
    sky: "Céu",
    sun: "Sol",
  },
  theme: "Tema",
  themeNames: { grafite: "Grafite", mel: "Mel" },
  arrivalFrom: (name, when) => `${name}. ${when}`,
  arrivalHint: (name, when) =>
    `${name} entrou com a sua conta Google e vê todas as suas notas. ${when}.`,
  arrivalMine: "Sim, é meu",
  arrivalNotMine:
    "Se não é, encerre o acesso e tire o aparelho da sua conta Google também. Sem isso, quem estiver com ele pode entrar de novo.",
  arrivalTitle: "Um novo aparelho entrou",
  arrivalTitleAsk: "Este aparelho é seu?",
  browsers: "Aparelhos com acesso",
  connectedHere: "Acesso permitido",
  continueAtEnd: "Continuar no fim",
  continueOn: "Continuar",
  createCollection: (name) => `Criar a coleção ${name}`,
  createdCollections: "Ele só vê coleções, e você ainda não tem nenhuma.",
  endOneHint:
    "Suas notas saem dele assim que houver conexão. O que foi escrito nele e ainda não foi enviado também é apagado.",
  endOneTitle: (name, personal) =>
    `Encerrar o acesso ${personal ? "completo" : "de trabalho"} de ${name}?`,
  endOthersHint:
    "Só este continua com acesso. Suas notas saem dos outros assim que eles tiverem conexão, e o que foi escrito neles e ainda não foi enviado também é apagado.",
  googleDevices: "Aparelhos na sua conta Google",
  lostDevice:
    "Se você perdeu o aparelho, tire também o acesso dele à sua conta Google. Sem isso, quem estiver com ele pode entrar de novo.",
  requestGone: "Este pedido não vale mais",
  requestGoneHint:
    "Ele já foi respondido ou passou dos 10 minutos. Mostre outro código no computador.",
  requestNotFound:
    "Nenhum pedido tem este código. Confira os números ou mostre outro código no computador.",
  requestNumber: "A tela do computador deve mostrar este número",
  requestSignIn: "Entre de novo para responder a este pedido.",
  requestTitle: (name) => `Liberar ${name}?`,
  signInAgain: "Entrar de novo",
  thisBrowser: "Este aparelho",
  workCollection: "Trabalho",
  accessEndsAt: (names, hour) => `Vê só ${names}. O acesso acaba às ${hour}.`,
  accessOver: "O prazo de acesso acabou",
  accessOverHint:
    "As notas saíram desta tela. Quando houver conexão, você pode pedir acesso de novo.",
  askAgain: "Pedir acesso de novo",
  askAgainHint:
    "Com um novo acesso, o texto é enviado daqui sozinho. O pedido abre em outra aba, para esta continuar aberta.",
  checkingAccess: "Conferindo o acesso deste computador…",
  chooseWhere: "Onde guardar?",
  discard: "Descartar texto",
  discardHint: "Ele não foi salvo e está só nesta janela.",
  discardTitle: "Descartar este texto?",
  leftHint: "Está só nesta janela. Copie antes de fechar.",
  leftTitle: (count) =>
    count === 1
      ? "1 texto não foi enviado"
      : `${count} textos não foram enviados`,
  nextNoteWaits: "A próxima nota espera esta ser salva.",
  notSentText: "Texto não salvo",
  openText: "Abrir o texto",
  preserved: "Seu texto foi guardado",
  preservedHint:
    "Esta nota mudou em outro aparelho, e aqui está a versão mais nova. O que você escreveu ficou guardado à parte, nos seus aparelhos pessoais.",
  refusedFullAtWork:
    "Seu Pingo chegou ao limite de notas ou de texto. Este texto está só aqui e será enviado sozinho quando houver espaço. Esvazie a Lixeira em um aparelho pessoal, ou copie o texto.",
  restoreElsewhere: "Já está na Lixeira. Restaure em um aparelho pessoal",
  seenAtWork: "Aparece no trabalho e nos seus aparelhos",
  signOutWorkHint:
    "Suas notas saem deste navegador. Para voltar, peça acesso com outro QR code.",
  undecided: "Escolha onde guardar para salvar",
  goOn: "Continuar",
  goToEnd: "Ir para o fim",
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
  destination: "Destino",
  inbox: "Inbox",
  keepIn: "Guardar em",
  newCollection: "Nova coleção",
  nowVisible: (count, names, until) =>
    count === 0
      ? `Nenhuma nota em ${names} ainda. As próximas ficam visíveis até ${until}.`
      : `${count === 1 ? "1 nota" : `${count} notas`} de ${names} e as próximas ficam visíveis até ${until}.`,
  copiedStays: "O texto que já foi copiado não volta.",
  onlyPersonal: "Só aparelhos pessoais",
  seesOnly: (names, until) => `Vê só ${names}, até ${until}`,
  tomorrow: "amanhã",
  visibleAtWork: "Visível no trabalho",
  visibleOn: (browser, others) =>
    `Visível no trabalho: ${browser}${others > 0 ? ` e mais ${others}` : ""}`,
  whatItSees: "O que ele pode ver",
  howLong: "Por quanto tempo",
  accessEnded: "Acesso encerrado",
  accessRefused: "Pedido recusado",
  allow: "Permitir acesso",
  backToNotes: "Voltar às notas",
  backToReading: "Voltar à leitura",
  body: "Texto da nota",
  bodyHint: "O que você quer guardar?",
  browserOn: (name, system) => `${name} no ${system}`,
  browsersFailed: "A lista não chegou. Ela volta sozinha com a conexão.",
  cancel: "Cancelar",
  connectedNow: "Conectado agora",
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
  emptyGrid: "Suas notas aparecem aqui",
  emptyGridHint: (address) =>
    `Abra ${address} no celular, entre com a mesma conta Google e escreva a primeira. Ela chega aqui sozinha.`,
  emptyGridOnPhone:
    "Toque no + e escreva a primeira. Ela chega sozinha aos seus outros aparelhos.",
  emptyGridHere: "Para escrever neste computador:",
  emptyGridWork: (names) =>
    `O que você guardar em ${names} no celular chega aqui sozinho.`,
  emptyNote: "Nota vazia",
  endAccess: "Encerrar acesso",
  endAccessOf: (name) => `Encerrar acesso: ${name}`,
  endOthers: "Encerrar todos os outros",
  endOthersTitle: "Encerrar o acesso de todos os outros?",
  flyPingo: "Dar uma volta com o Pingo",
  failed: "Não deu certo. Confira sua conexão e tente de novo.",
  firstDelivery: "A primeira nota de outro aparelho",
  fresh: "Nova",
  fullAccess: "Acesso completo",
  keptHere: "O que você escreveu está guardado neste aparelho.",
  keptNotes: (count) =>
    count === 1 ? "Nota guardada" : `${count} notas guardadas`,
  lastUsed: (day, hour) => `Último uso: ${day}, ${hour}`,
  menu: "Pingo, menu",
  newNote: "Nova nota",
  newNotes: (count) => (count === 1 ? "1 nota nova" : `${count} notas novas`),
  noteCount: (count) => (count === 1 ? "1 nota" : `${count} notas`),
  notes: "Notas",
  notFound: "Esta página não existe.",
  noteNotFound: "Esta nota não está aqui.",
  notSaved: "Não salva",
  offline: "Sem conexão.",
  offlineArchive: "O arquivo e a Lixeira voltam com a conexão.",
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
  refusedLongText: (size, most) =>
    `O texto tem ${size} KB, e o limite é ${most} KB. Nada foi cortado. Para salvar, encurte o texto ou passe uma parte para outra nota.`,
  refusedLongTitle: (size, most) =>
    `O título tem ${size} caracteres, e o limite é ${most}. Nada foi cortado. Para salvar, passe uma parte para o texto.`,
  retrying: "Ainda não salvo. Tentando de novo…",
  saved: "Salvo",
  saving: "Salvando…",
  search: "Buscar",
  searchClose: "Fechar",
  searchField: "Título, texto ou etiqueta",
  searchFirst: (count) =>
    `As ${count} mais recentes. Escreva mais para achar as outras.`,
  searchFirstNear: (count) =>
    `As ${count} mais recentes. Corrija a palavra para achar as outras.`,
  searchNear: "Com palavras parecidas",
  searchNotes: "Buscar notas",
  searchNothing: (query) => `Nada com “${query}”`,
  searchNothingHint: "Tente uma palavra do meio do texto.",
  searchOnlyNear: (query) => `Nada com “${query}”. Com palavras parecidas:`,
  searchOnly: (names) => `Este navegador busca só em ${names}.`,
  searchOpen: "Abrir nota",
  searchRecent: "Recentes",
  searchResults: (count) =>
    count === 1 ? "1 resultado" : `${count} resultados`,
  searchResultsNear: (count) => `${count} com palavras parecidas`,
  signedOut: "É preciso entrar de novo.",
  signedOutList: "Suas outras notas voltam quando você entrar.",
  signOut: "Sair",
  signOutChecking: "Conferindo o que falta enviar…",
  signOutHint:
    "Suas notas saem deste navegador. Para voltar, entre com o Google.",
  signOutTitle: "Sair do Pingo?",
  stay: "Ficar",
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

/** When **Trash** erases a **Note**. `null` while the server did not say. */
export const erasureOf = (moment: number | null) => {
  if (moment === null) {
    return text.pending;
  }
  return moment - Date.now() > DAY_MILLIS
    ? text.erasesOn(dayAndMonth.format(moment))
    : text.erasesSoon;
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

const unit = (name: "hour" | "minute") =>
  new Intl.NumberFormat(language, {
    style: "unit",
    unit: name,
    unitDisplay: "long",
  });
const inMinutes = unit("minute");
const inHours = unit("hour");

/** How long to wait, never less than it takes. */
export const waitOf = (seconds: number) => {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return minutes < 60
    ? inMinutes.format(minutes)
    : inHours.format(Math.ceil(minutes / 60));
};

const list = new Intl.ListFormat(language);

/** Several names in one phrase. */
export const listOf = (names: readonly string[]) => list.format(names);
