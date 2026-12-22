import { language } from "#text";

const en = {
  activate: "Activate this browser",
  activationHint:
    "This will be your first Pingo browser. It keeps access even when the sign-in expires, so only activate it on a device that is yours.",
  activationTitle: "Is this your own device?",
  anotherAccount: "Use another account",
  approvalHint:
    "Approve this browser there. Check that the number is the same.",
  approvalNote:
    "None of your notes show up here before that. The request is good for 10 minutes.",
  approvalTitle: "Open Pingo where you already use it",
  askAgain: "Ask again",
  back: "Back",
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
  codeUsed: "The code you used no longer works. Store this one.",
  copyCode: "Copy code",
  endedHint:
    "Your notes were erased from here. To use Pingo in this browser again, ask for access.",
  endedTitle: "This browser's access was ended",
  expiredHint:
    "Nobody answered within 10 minutes. Ask again with Pingo open in a browser you already use.",
  expiredTitle: "The request expired",
  failed: "That did not work. Check your connection and try again.",
  invitationHint:
    "Pingo only opens by invitation, and there is none for this Google account. Nothing was created for it.",
  invitationTitle: "This account was not invited",
  lostBrowsers: "I lost my other browsers",
  newCode: "Create a new code",
  number: "Number",
  privacy: "Privacy",
  recover: "Recover access",
  recoveryHint:
    "Use the code you stored when you activated your first browser. This becomes your only browser, and access from all the others ends.",
  recoveryRefused: "That is not your current code. Check it and try again.",
  recoveryTitle: "Recover your access",
  recoveryTooMany: "Too many attempts. Wait 15 minutes and try again.",
  refusedHint:
    "One of your browsers refused the request. If that was a mistake, ask again and check the number.",
  refusedTitle: "This browser was not let in",
  signedInAs: "Signed in as",
  signIn: "Sign in with Google",
  signInAgain: "Sign in again",
  signInExpired: "Your sign-in expired.",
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
  approvalHint: "Aprove este navegador por lá. Confira se o número é o mesmo.",
  approvalNote:
    "Nada das suas notas aparece aqui antes da aprovação. O pedido vale por 10 minutos.",
  approvalTitle: "Abra o Pingo onde você já usa",
  askAgain: "Pedir de novo",
  back: "Voltar",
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
  codeUsed: "O código que você usou não vale mais. Guarde este.",
  copyCode: "Copiar código",
  endedHint:
    "Suas notas foram apagadas daqui. Para voltar a usar o Pingo neste navegador, peça acesso.",
  endedTitle: "O acesso deste navegador foi encerrado",
  expiredHint:
    "Ninguém respondeu em 10 minutos. Peça de novo com o Pingo aberto em um navegador que você já usa.",
  expiredTitle: "O pedido expirou",
  failed: "Não deu certo. Confira sua conexão e tente de novo.",
  invitationHint:
    "O Pingo só abre com convite, e não há um para esta conta Google. Nada foi criado para ela.",
  invitationTitle: "Esta conta não foi convidada",
  lostBrowsers: "Perdi meus outros navegadores",
  newCode: "Criar um código novo",
  number: "Número",
  privacy: "Privacidade",
  recover: "Recuperar acesso",
  recoveryHint:
    "Use o código que você guardou ao ativar o primeiro navegador. Este passa a ser seu único navegador, e o acesso de todos os outros termina.",
  recoveryRefused: "Este não é o seu código atual. Confira e tente de novo.",
  recoveryTitle: "Recupere seu acesso",
  recoveryTooMany:
    "Foram muitas tentativas. Espere 15 minutos e tente de novo.",
  refusedHint:
    "O pedido foi recusado em um navegador seu. Se foi engano, peça de novo e confira o número.",
  refusedTitle: "Este navegador não foi aceito",
  signedInAs: "Você entrou como",
  signIn: "Entrar com o Google",
  signInAgain: "Entrar de novo",
  signInExpired: "Sua entrada expirou.",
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
