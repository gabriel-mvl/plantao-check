// Bot API do Telegram (formato HTML): mensagens, botões, documentos e arquivos.

export function escHtml(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const LIMITE = 4000; // o Telegram aceita até 4096 caracteres por mensagem

export type Botao = { text: string; callback_data?: string; url?: string };
export type Teclado = Botao[][];

function token(): string | null {
  const t = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!t) console.error("TELEGRAM_BOT_TOKEN não configurado");
  return t ?? null;
}

/** Chama um método da Bot API com corpo JSON. Devolve o campo "result" ou null. */
export async function apiTelegram<T = unknown>(metodo: string, corpo: Record<string, unknown>, ms = 15_000): Promise<T | null> {
  const t = token();
  if (!t) return null;
  const resp = await fetch(`https://api.telegram.org/bot${t}/${metodo}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(ms),
  }).catch((e) => { console.error("Telegram:", e); return null; });
  if (!resp) return null;
  const j = await resp.json().catch(() => null);
  if (!resp.ok || !j?.ok) { console.error("Telegram", metodo, resp.status, JSON.stringify(j)); return null; }
  return j.result as T;
}

function cortar(html: string): string {
  return html.length > LIMITE ? html.slice(0, LIMITE - 20) + "\n…" : html;
}

export async function enviarTelegram(chatId: number | string, html: string, teclado?: Teclado, respostaA?: number): Promise<boolean> {
  const r = await apiTelegram("sendMessage", {
    chat_id: chatId, text: cortar(html), parse_mode: "HTML", disable_web_page_preview: true,
    ...(teclado ? { reply_markup: { inline_keyboard: teclado } } : {}),
    ...(respostaA ? { reply_parameters: { message_id: respostaA, allow_sending_without_reply: true } } : {}),
  });
  return r !== null;
}

/** Pede uma resposta: o Telegram abre o teclado já respondendo a esta mensagem. */
export async function pedirResposta(chatId: number, html: string, dica: string): Promise<boolean> {
  const r = await apiTelegram("sendMessage", {
    chat_id: chatId, text: html, parse_mode: "HTML",
    reply_markup: { force_reply: true, input_field_placeholder: dica.slice(0, 64) },
  });
  return r !== null;
}

export async function editarMensagem(chatId: number, mensagemId: number, html: string, teclado?: Teclado): Promise<boolean> {
  const r = await apiTelegram("editMessageText", {
    chat_id: chatId, message_id: mensagemId, text: cortar(html), parse_mode: "HTML", disable_web_page_preview: true,
    reply_markup: { inline_keyboard: teclado ?? [] },
  });
  return r !== null;
}

export async function responderBotao(callbackId: string, texto?: string): Promise<void> {
  await apiTelegram("answerCallbackQuery", { callback_query_id: callbackId, ...(texto ? { text: texto } : {}) });
}

export async function digitando(chatId: number, acao: "typing" | "upload_document" = "typing"): Promise<void> {
  await apiTelegram("sendChatAction", { chat_id: chatId, action: acao }, 5_000);
}

/** Envia um arquivo (ex.: relatório em PDF) como documento. */
export async function enviarDocumento(chatId: number, nome: string, bytes: Uint8Array, legendaHtml?: string, tipo = "application/pdf"): Promise<boolean> {
  const t = token();
  if (!t) return false;
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("document", new Blob([bytes as Uint8Array<ArrayBuffer>], { type: tipo }), nome);
  if (legendaHtml) { form.append("caption", legendaHtml.slice(0, 1000)); form.append("parse_mode", "HTML"); }
  const resp = await fetch(`https://api.telegram.org/bot${t}/sendDocument`, { method: "POST", body: form, signal: AbortSignal.timeout(30_000) })
    .catch((e) => { console.error("Telegram documento:", e); return null; });
  if (!resp?.ok) console.error("Telegram documento HTTP", resp?.status, await resp?.text().catch(() => ""));
  return !!resp?.ok;
}

/** Baixa um arquivo enviado ao bot (limite da Bot API: 20 MB). */
export async function baixarArquivo(fileId: string): Promise<Uint8Array | null> {
  const t = token();
  if (!t) return null;
  const info = await apiTelegram<{ file_path?: string }>("getFile", { file_id: fileId });
  if (!info?.file_path) return null;
  const resp = await fetch(`https://api.telegram.org/file/bot${t}/${info.file_path}`, { signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!resp?.ok) return null;
  return new Uint8Array(await resp.arrayBuffer());
}
