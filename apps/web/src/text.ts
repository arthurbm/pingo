const en = {
  connecting: "Connecting…",
  notFound: "This page does not exist.",
  pingFailed: "The ping was not saved. Try again.",
  pings: (count: number) =>
    ({ 0: "No pings yet.", 1: "1 ping." })[count] ?? `${count} pings.`,
  reconnecting: "Reconnecting…",
  sendPing: "Send a ping",
};

type Catalog = typeof en;

const ptBR: Catalog = {
  connecting: "Conectando…",
  notFound: "Esta página não existe.",
  pingFailed: "O ping não foi salvo. Tente de novo.",
  pings: (count) =>
    ({ 0: "Nenhum ping ainda.", 1: "1 ping." })[count] ?? `${count} pings.`,
  reconnecting: "Reconectando…",
  sendPing: "Enviar ping",
};

const PORTUGUESE = /^pt\b/iu;
const SUPPORTED = /^(?:pt|en)\b/iu;

const preferred =
  navigator.languages.find((tag) => SUPPORTED.test(tag)) ?? "en";

/** The interface language, from the device's preferences. */
export const language = PORTUGUESE.test(preferred) ? "pt-BR" : "en";

/** Every interface text, in the device's language. User text never goes here. */
export const text: Catalog = language === "pt-BR" ? ptBR : en;
