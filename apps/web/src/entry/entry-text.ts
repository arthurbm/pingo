import { language } from "#text";

const en = {
  activate: "Activate this browser",
  activationHint:
    "This will be your first Pingo browser. It keeps access even when the sign-in expires, so only activate it on a device that is yours.",
  activationTitle: "Is this your own device?",
  anotherAccount: "Use another account",
  approvalHint:
    "You already use Pingo in another browser, and this one still needs its approval. None of your notes are here.",
  approvalTitle: "This browser is waiting for approval",
  checkAgain: "Check again",
  code: "Recovery code",
  codeCopied: "Code copied",
  codeCopyFailed:
    "Your browser did not let Pingo copy. Select the code instead.",
  codeHint:
    "It gets you back in if you lose your devices. Keep it somewhere safe outside Pingo, because it will not be shown again.",
  codeLostHint:
    "The previous one can no longer be shown. Create another, and the previous one stops working.",
  codeLostTitle: "You still need to store a recovery code",
  codeReplaced:
    "Another window created a newer code, so this one no longer works.",
  codeStored: "I stored the code",
  codeTitle: "Store your recovery code",
  copyCode: "Copy code",
  failed: "That did not work. Check your connection and try again.",
  invitationHint:
    "Pingo only opens by invitation, and there is none for this Google account. Nothing was created for it.",
  invitationTitle: "This account was not invited",
  newCode: "Create a new code",
  privacy: "Privacy",
  signedInAs: "Signed in as",
  signIn: "Sign in with Google",
  signInAgain: "Sign in again",
  signInExpired: "Your sign-in expired. What you write stays in this window.",
  signInFailedHint: "Google did not finish the sign-in. Nothing was changed.",
  signInFailedTitle: "You are not signed in yet",
  signInHint:
    "Your thoughts, prompts and snippets, on all your devices. By invitation only.",
  signInTitle: "Sign in to Pingo",
  terms: "Terms",
  tryAgain: "Try again",
  unreachableHint: "Check your connection and try again.",
  unreachableTitle: "Pingo could not be reached",
};

const ptBR: typeof en = {
  activate: "Ativar este navegador",
  activationHint:
    "Este será seu primeiro navegador no Pingo. Ele mantém o acesso mesmo quando a entrada expira, então ative só em um aparelho seu.",
  activationTitle: "Este aparelho é seu?",
  anotherAccount: "Usar outra conta",
  approvalHint:
    "Você já usa o Pingo em outro navegador, e este ainda precisa da aprovação dele. Nenhuma nota sua está aqui.",
  approvalTitle: "Este navegador aguarda aprovação",
  checkAgain: "Verificar de novo",
  code: "Código de recuperação",
  codeCopied: "Código copiado",
  codeCopyFailed:
    "O navegador não deixou o Pingo copiar. Selecione o código para copiar.",
  codeHint:
    "Ele devolve seu acesso se você perder seus aparelhos. Guarde em um lugar seguro fora do Pingo, porque ele não aparece de novo.",
  codeLostHint:
    "O anterior não pode mais ser mostrado. Crie outro, e o anterior deixa de valer.",
  codeLostTitle: "Falta guardar um código de recuperação",
  codeReplaced:
    "Outra janela criou um código mais novo, então este não vale mais.",
  codeStored: "Já guardei o código",
  codeTitle: "Guarde seu código de recuperação",
  copyCode: "Copiar código",
  failed: "Não deu certo. Confira sua conexão e tente de novo.",
  invitationHint:
    "O Pingo só abre com convite, e não há um para esta conta Google. Nada foi criado para ela.",
  invitationTitle: "Esta conta não foi convidada",
  newCode: "Criar um código novo",
  privacy: "Privacidade",
  signedInAs: "Você entrou como",
  signIn: "Entrar com o Google",
  signInAgain: "Entrar de novo",
  signInExpired: "Sua entrada expirou. O que você escrever fica nesta janela.",
  signInFailedHint: "O Google não concluiu a entrada. Nada mudou.",
  signInFailedTitle: "Você ainda não entrou",
  signInHint:
    "Seus pensamentos, prompts e trechos em todos os seus aparelhos. Só com convite.",
  signInTitle: "Entrar no Pingo",
  terms: "Termos",
  tryAgain: "Tentar de novo",
  unreachableHint: "Confira sua conexão e tente de novo.",
  unreachableTitle: "Não foi possível falar com o Pingo",
};

/** Every text of the entry screens, in the device's language. */
export const entryText = language === "pt-BR" ? ptBR : en;
