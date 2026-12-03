// Recebe as mensagens enviadas ao bot do Telegram.
// Comandos: /start <código> (vincula), /processos, /desconectar, /ajuda
// O Telegram envia o cabeçalho X-Telegram-Bot-Api-Secret-Token definido no setWebhook.
import { formatarNumero } from "../_shared/cnj.ts";
import { admin } from "../_shared/monitor.ts";
import { enviarTelegram, escHtml } from "../_shared/telegram.ts";

const AJUDA =
  "<b>PlantãoCheck — alertas de processos</b>\n" +
  "Para conectar: no app, abra <i>Processos monitorados</i> e toque em <i>Conectar Telegram</i>.\n\n" +
  "/processos — lista os processos monitorados\n" +
  "/desconectar — para de receber alertas neste chat";

Deno.serve(async (req) => {
  const segredo = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
  if (!segredo || req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== segredo) {
    return new Response("forbidden", { status: 403 });
  }
  const update = await req.json().catch(() => null);
  const mensagem = update?.message;
  // só conversas privadas com o bot
  if (!mensagem?.text || mensagem.chat?.type !== "private") return new Response("ok");

  const chatId: number = mensagem.chat.id;
  const [comando, argumento] = String(mensagem.text).trim().split(/\s+/, 2);
  const db = admin();

  try {
    if (comando === "/start" && argumento) {
      const { data: vinculo } = await db.from("telegram_vinculos").select("user_id, codigo_expira")
        .eq("codigo", argumento).maybeSingle();
      if (!vinculo || new Date(vinculo.codigo_expira) < new Date()) {
        await enviarTelegram(chatId, "Código inválido ou expirado. No app, toque de novo em <i>Conectar Telegram</i>.");
      } else {
        await db.from("telegram_vinculos").update({
          chat_id: chatId, username: mensagem.from?.username ?? null,
          vinculado_em: new Date().toISOString(), codigo: null, codigo_expira: null,
        }).eq("user_id", vinculo.user_id);
        await enviarTelegram(chatId, "<b>Telegram conectado ao PlantãoCheck.</b>\nVocê vai receber aqui as novas movimentações e intimações dos processos cadastrados no app.");
      }
    } else if (comando === "/processos") {
      const { data: vinculos } = await db.from("telegram_vinculos").select("user_id").eq("chat_id", chatId);
      const ids = (vinculos ?? []).map((v) => v.user_id);
      if (!ids.length) {
        await enviarTelegram(chatId, "Este chat não está conectado.\n\n" + AJUDA);
      } else {
        const { data: procs } = await db.from("processos_monitorados")
          .select("numero, apelido, ativo, ultima_verificacao").in("user_id", ids).order("created_at");
        const linhas = (procs ?? []).map((p) =>
          `• ${escHtml(p.apelido ? `${p.apelido} — ` : "")}${formatarNumero(p.numero)}${p.ativo ? "" : " (pausado)"}`);
        await enviarTelegram(chatId, linhas.length ? `<b>Processos monitorados</b>\n${linhas.join("\n")}` : "Nenhum processo cadastrado. Cadastre no app.");
      }
    } else if (comando === "/desconectar") {
      await db.from("telegram_vinculos").delete().eq("chat_id", chatId);
      await enviarTelegram(chatId, "Pronto: este chat não recebe mais alertas. Para voltar, use <i>Conectar Telegram</i> no app.");
    } else {
      await enviarTelegram(chatId, AJUDA);
    }
  } catch (e) {
    console.error(e);
  }
  return new Response("ok");
});
