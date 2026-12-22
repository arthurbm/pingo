import { env } from "cloudflare:workers";
import type { Language } from "./language.ts";

const SENDER = { email: "login@pingonotes.com", name: "Pingo" };

const words: Record<
  Language,
  {
    readonly ignore: string;
    readonly intro: string;
    readonly subject: string;
    readonly valid: string;
  }
> = {
  en: {
    ignore:
      "If you did not ask for it, ignore this email. The code alone shows no notes: your phone still has to approve the browser.",
    intro: "Your code to sign in to Pingo:",
    subject: "Your Pingo code",
    valid: "It works for 10 minutes, once.",
  },
  "pt-BR": {
    ignore:
      "Se você não pediu, ignore este e-mail. O código sozinho não mostra nenhuma nota: seu celular ainda precisa aprovar o navegador.",
    intro: "Seu código para entrar no Pingo:",
    subject: "Seu código do Pingo",
    valid: "Ele vale por 10 minutos, uma única vez.",
  },
};

/** The code of a refused delivery, such as `E_RECIPIENT_PLAN_RESTRICTED`. */
const codeOf = (error: unknown) =>
  error instanceof Error && "code" in error ? String(error.code) : "unknown";

/**
 * Emails a PIN. The person hears nothing about a failure, because the answer
 * would tell whether the address has an account. The operator finds its code in
 * the log, without the address or the PIN. The PIN is not in the subject
 * either, which phones show while locked.
 */
export const sendPinEmail = async (
  to: string,
  pin: string,
  language: Language
): Promise<void> => {
  const { ignore, intro, subject, valid } = words[language];
  try {
    await env.EMAIL.send({
      from: SENDER,
      html: `<p>${intro}</p><p style="font-size:28px;font-weight:700;letter-spacing:.15em">${pin}</p><p>${valid}</p><p>${ignore}</p>`,
      subject,
      text: `${intro}\n\n${pin}\n\n${valid}\n\n${ignore}\n`,
      to,
    });
  } catch (error) {
    console.error("pin_send_failed", codeOf(error));
  }
};
