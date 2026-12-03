// Envio de mensagens pelo bot do Telegram (Bot API, formato HTML).

export function escHtml(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const LIMITE = 4000; // o Telegram aceita até 4096 caracteres por mensagem

export async function enviarTelegram(chatId: number | string, html: string): Promise<boolean> {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) { console.error("TELEGRAM_BOT_TOKEN não configurado"); return false; }
  const texto = html.length > LIMITE ? html.slice(0, LIMITE - 20) + "\n…" : html;
  const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: texto, parse_mode: "HTML", disable_web_page_preview: true }),
    signal: AbortSignal.timeout(15_000),
  }).catch((e) => { console.error("Telegram:", e); return null; });
  if (!resp) return false;
  if (!resp.ok) console.error("Telegram HTTP", resp.status, await resp.text().catch(() => ""));
  return resp.ok;
}
