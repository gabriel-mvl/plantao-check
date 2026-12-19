// Bot do PlantãoCheck no Telegram.
// Processos: /processos, /acompanhar, botões de detalhes, verificar, pausar e remover.
// Investigação digital: /ip (IP, domínio, e-mail + PDF), /contas (cadastros de um e-mail + PDF), /usuario (perfis por apelido + PDF), /telefone, /buscar (OSINT), foto ou vídeo como arquivo.
// Vínculo: /start <código> (gerado no app), /desconectar.
// O Telegram envia o cabeçalho X-Telegram-Bot-Api-Secret-Token definido no setWebhook.
import { somenteDigitos } from "../_shared/cnj.ts";
import { emSegundoPlano } from "../_shared/cadastro.ts";
import { admin } from "../_shared/monitor.ts";
import { normalizarAlvo } from "../_shared/rede.ts";
import { apiTelegram, editarMensagem, enviarTelegram, pedirResposta, responderBotao } from "../_shared/telegram.ts";
import { AJUDA, COMANDOS, type Ctx, MENU, type Msg, PEDIR, semComando } from "./comum.ts";
import { acompanhar, alternarPausa, confirmarRemocao, detalharProcesso, listarProcessos, remover, verificarAgora } from "./processos.ts";
import { analisarTelefone, consultarRedeBot, contasBot, midiaBot, osintBot, pdfMidia, pdfRede, telefoneBot, usuarioBot } from "./ferramentas.ts";

const NAO_CONECTADO =
  "Este chat ainda não está conectado ao PlantãoCheck.\n\n" +
  "No app, abra <i>Processos monitorados</i> e toque em <i>Conectar Telegram</i>. As ferramentas do bot ficam disponíveis depois da conexão.";

// Registra o menu de comandos uma vez por instância da função
let comandosRegistrados = false;
async function registrarComandos() {
  if (comandosRegistrados) return;
  comandosRegistrados = true;
  await apiTelegram("setMyCommands", { commands: COMANDOS, language_code: "pt" });
  await apiTelegram("setMyCommands", { commands: COMANDOS });
}

async function contexto(db: ReturnType<typeof admin>, chatId: number): Promise<Ctx> {
  const { data } = await db.from("telegram_vinculos").select("user_id").eq("chat_id", chatId).limit(1);
  return { db, chatId, userId: data?.[0]?.user_id ?? null };
}

const ehCnj = (t: string) => /^[\d.\-\s]{20,30}(\s.*)?$/.test(t.trim()) && somenteDigitos(t.trim().split(/\s(?=[^\d.\-\s])/)[0]).length === 20;

/** Mensagens de texto e arquivos. */
async function tratarMensagem(ctx: Ctx, m: Msg) {
  const texto: string = String(m.text ?? "").trim();
  const [comando, ...resto] = texto.split(/\s+/);
  const cmd = comando?.startsWith("/") ? comando.replace(/@\w+$/, "").toLowerCase() : "";
  const arg = resto.join(" ");

  // Vínculo com o app
  if (cmd === "/start" && arg) {
    const { data: v } = await ctx.db.from("telegram_vinculos").select("user_id, codigo_expira").eq("codigo", arg).maybeSingle();
    if (!v || new Date(v.codigo_expira) < new Date()) {
      await enviarTelegram(ctx.chatId, "Código inválido ou expirado. No app, toque de novo em <i>Conectar Telegram</i>.");
      return;
    }
    await ctx.db.from("telegram_vinculos").update({
      chat_id: ctx.chatId, username: m.from?.username ?? null, vinculado_em: new Date().toISOString(), codigo: null, codigo_expira: null,
    }).eq("user_id", v.user_id);
    await enviarTelegram(ctx.chatId, "<b>Telegram conectado ao PlantãoCheck.</b>\nVocê vai receber aqui as novas movimentações e intimações dos seus processos e pode usar as ferramentas abaixo.", MENU);
    return;
  }
  if (!ctx.userId) { await enviarTelegram(ctx.chatId, NAO_CONECTADO); return; }

  if (m.document || m.photo || m.video || m.animation) { await midiaBot(ctx, m); return; }

  // Respostas aos pedidos do menu
  const pedido = String(m.reply_to_message?.text ?? "");
  if (!cmd && pedido) {
    if (pedido.startsWith(PEDIR.rede)) return consultarRedeBot(ctx, texto, m.message_id);
    if (pedido.startsWith(PEDIR.osint)) return osintBot(ctx, texto, undefined, m.message_id);
    if (pedido.startsWith(PEDIR.processo)) return acompanhar(ctx, texto);
    if (pedido.startsWith(PEDIR.contas)) return contasBot(ctx, texto, m.message_id);
    if (pedido.startsWith(PEDIR.usuario)) return usuarioBot(ctx, texto, m.message_id);
    if (pedido.startsWith(PEDIR.telefone)) return telefoneBot(ctx, texto, m.message_id);
  }

  switch (cmd) {
    case "/start": case "/menu":
      await enviarTelegram(ctx.chatId, "<b>PlantãoCheck</b> — escolha uma opção:", MENU); return;
    case "/ajuda": case "/help":
      await enviarTelegram(ctx.chatId, AJUDA, [[{ text: "« Menu", callback_data: "m:menu" }]]); return;
    case "/processos": return listarProcessos(ctx);
    case "/acompanhar":
      if (!arg) { await pedirResposta(ctx.chatId, PEDIR.processo, "1234567-89.2025.8.26.0000 apelido"); return; }
      return acompanhar(ctx, arg);
    case "/ip": case "/dominio": case "/email": case "/provedor":
      if (!arg) { await pedirResposta(ctx.chatId, PEDIR.rede, "177.33.10.20 ou golpe.com.br"); return; }
      return consultarRedeBot(ctx, arg, m.message_id);
    case "/buscar": case "/osint":
      if (!arg) { await pedirResposta(ctx.chatId, PEDIR.osint, "Nome, @usuário, telefone…"); return; }
      return osintBot(ctx, arg, undefined, m.message_id);
    case "/contas":
      if (!arg) { await pedirResposta(ctx.chatId, PEDIR.contas, "nome@provedor.com"); return; }
      return contasBot(ctx, arg, m.message_id);
    case "/usuario": case "/perfis":
      if (!arg) { await pedirResposta(ctx.chatId, PEDIR.usuario, "joao.silva88"); return; }
      return usuarioBot(ctx, arg, m.message_id);
    case "/telefone": case "/tel":
      if (!arg) { await pedirResposta(ctx.chatId, PEDIR.telefone, "(11) 91234-5678"); return; }
      return telefoneBot(ctx, arg, m.message_id);
    case "/midia":
      await enviarTelegram(ctx.chatId, "Envie a foto ou o vídeo <b>como arquivo</b>: toque no 📎, escolha <i>Arquivo</i> e selecione o item. Fotos enviadas do jeito normal chegam sem metadados."); return;
    case "/desconectar":
      await ctx.db.from("telegram_vinculos").delete().eq("chat_id", ctx.chatId);
      await enviarTelegram(ctx.chatId, "Pronto: este chat não recebe mais alertas e as ferramentas foram desligadas. Para voltar, use <i>Conectar Telegram</i> no app.");
      return;
  }
  if (cmd) { await enviarTelegram(ctx.chatId, "Comando não reconhecido.", MENU); return; }

  // Texto solto: reconhece número de processo, IP, domínio ou e-mail
  if (ehCnj(texto)) {
    await enviarTelegram(ctx.chatId, "Parece um número de processo. O que deseja?", [[{ text: "➕ Acompanhar este processo", callback_data: "x:acompanhar" }]], m.message_id);
    return;
  }
  const alvo = normalizarAlvo(texto);
  if (alvo && !/\s/.test(texto)) {
    const nome = { ip: "um endereço IP", dominio: "um domínio", email: "um e-mail" }[alvo.tipo];
    await enviarTelegram(ctx.chatId, `Parece ${nome}. O que deseja?`, [
      [{ text: "🌐 Titular e provedor", callback_data: "r:rede" }, { text: "🔎 Pesquisa OSINT", callback_data: "o:auto" }],
      ...(alvo.tipo === "email" ? [[{ text: "📧 Contas vinculadas a este e-mail", callback_data: "c:email" }]] : []),
    ], m.message_id);
    return;
  }
  if (/^[\d\s()+.-]+$/.test(texto) && analisarTelefone(texto)) {
    await enviarTelegram(ctx.chatId, "Parece um telefone. O que deseja?", [
      [{ text: "📱 Analisar telefone", callback_data: "t:tel" }, { text: "🔎 Pesquisa OSINT", callback_data: "o:telefone" }],
    ], m.message_id);
    return;
  }
  if (/^@?[\w.-]{3,40}$/.test(texto) && (/^@/.test(texto) || /\d|_|\./.test(texto))) {
    await enviarTelegram(ctx.chatId, "Parece um nome de usuário. O que deseja?", [
      [{ text: "👤 Procurar perfis", callback_data: "u:usuario" }, { text: "🔎 Pesquisa OSINT", callback_data: "o:usuario" }],
    ], m.message_id);
    return;
  }
  if (texto.length >= 3 && texto.length <= 120) {
    await enviarTelegram(ctx.chatId, "Quer pesquisar este termo em fontes abertas?", [
      [{ text: "🔎 Pesquisa OSINT", callback_data: "o:auto" }, { text: "« Menu", callback_data: "m:menu" }],
    ], m.message_id);
    return;
  }
  await enviarTelegram(ctx.chatId, "Escolha uma opção:", MENU);
}

/** Botões (callback_query). */
async function tratarBotao(ctx: Ctx, q: Msg) {
  const dados: string = q.data ?? "";
  const msg = q.message;
  const msgId: number = msg?.message_id;
  const original = msg?.reply_to_message; // mensagem do usuário a que o bot respondeu
  const termo = original ? semComando(original.text ?? "") : "";
  if (!ctx.userId) { await responderBotao(q.id, "Chat não conectado ao PlantãoCheck."); return; }
  const [grupo, acao, id] = dados.split(":");

  if (grupo === "m") {
    await responderBotao(q.id);
    if (acao === "menu") return void await editarMensagem(ctx.chatId, msgId, "<b>PlantãoCheck</b> — escolha uma opção:", MENU);
    if (acao === "ajuda") return void await editarMensagem(ctx.chatId, msgId, AJUDA, [[{ text: "« Menu", callback_data: "m:menu" }]]);
    if (acao === "rede") return void await pedirResposta(ctx.chatId, PEDIR.rede, "177.33.10.20 ou golpe.com.br");
    if (acao === "osint") return void await pedirResposta(ctx.chatId, PEDIR.osint, "Nome, @usuário, telefone…");
    if (acao === "processo") return void await pedirResposta(ctx.chatId, PEDIR.processo, "1234567-89.2025.8.26.0000 apelido");
    if (acao === "contas") return void await pedirResposta(ctx.chatId, PEDIR.contas, "nome@provedor.com");
    if (acao === "usuario") return void await pedirResposta(ctx.chatId, PEDIR.usuario, "joao.silva88");
    if (acao === "telefone") return void await pedirResposta(ctx.chatId, PEDIR.telefone, "(11) 91234-5678");
    if (acao === "midia") return void await enviarTelegram(ctx.chatId, "Envie a foto ou o vídeo <b>como arquivo</b>: toque no 📎, escolha <i>Arquivo</i> e selecione o item. Fotos enviadas do jeito normal chegam sem metadados.");
    return;
  }
  if (grupo === "p") {
    if (acao === "l") { await responderBotao(q.id); return listarProcessos(ctx, msgId); }
    if (acao === "v") { await responderBotao(q.id); return detalharProcesso(ctx, id, msgId); }
    if (acao === "a") return responderBotao(q.id, await alternarPausa(ctx, id, msgId));
    if (acao === "r") { await responderBotao(q.id); return confirmarRemocao(ctx, id, msgId); }
    if (acao === "R") return responderBotao(q.id, await remover(ctx, id, msgId));
    if (acao === "c") return responderBotao(q.id, await verificarAgora(ctx, id));
    return responderBotao(q.id);
  }
  if (grupo === "x" && acao === "acompanhar") {
    await responderBotao(q.id);
    if (!termo) return void await enviarTelegram(ctx.chatId, "Envie de novo o número do processo.");
    return acompanhar(ctx, termo);
  }
  if (grupo === "r") {
    if (acao === "pdf") {
      await responderBotao(q.id, "Gerando o relatório…");
      // o alvo vem da própria resposta do bot (vale também para "Consultar o IP do site")
      const txt = String(msg?.text ?? "");
      const alvo = txt.match(/^IP:\s*(\S+)/m)?.[1] || txt.match(/Domínio do e-mail (\S+)/)?.[1] || txt.split("\n")[0].trim() || termo;
      return alvo ? pdfRede(ctx, alvo) : void await enviarTelegram(ctx.chatId, "Não encontrei o termo consultado. Consulte de novo com /ip.");
    }
    if (acao === "ipsite") {
      await responderBotao(q.id);
      const ip = String(msg?.text ?? "").match(/IP do site:\s*([0-9a-f.:]+)/i)?.[1];
      return ip ? consultarRedeBot(ctx, ip) : undefined;
    }
    if (acao === "rede") { await responderBotao(q.id); return consultarRedeBot(ctx, termo, original?.message_id); }
  }
  if (grupo === "o") {
    await responderBotao(q.id);
    // na própria lista OSINT, o termo está na mensagem original do usuário
    return osintBot(ctx, termo, acao === "auto" ? undefined : acao, original?.message_id);
  }
  if (grupo === "c" && acao === "email") {
    await responderBotao(q.id, "Verificando…");
    // o e-mail vem da mensagem do usuário ou, no resultado de /ip, da linha "Domínio do e-mail"
    const email = termo.match(/\S+@\S+/)?.[0] ?? String(msg?.text ?? "").match(/[^\s@]+@[^\s@]+\.[^\s@]+/)?.[0] ?? "";
    return contasBot(ctx, email, original?.message_id);
  }
  if (grupo === "u" && acao === "usuario") {
    await responderBotao(q.id, "Procurando…");
    return usuarioBot(ctx, termo, original?.message_id);
  }
  if (grupo === "t" && acao === "tel") {
    await responderBotao(q.id);
    return telefoneBot(ctx, termo, original?.message_id);
  }
  if (grupo === "a" && acao === "pdf") {
    await responderBotao(q.id, "Gerando o relatório…");
    return original ? pdfMidia(ctx, original) : void await enviarTelegram(ctx.chatId, "Não encontrei o arquivo original. Envie-o de novo como arquivo.");
  }
  await responderBotao(q.id);
}

Deno.serve(async (req) => {
  const segredo = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
  if (!segredo || req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== segredo) {
    return new Response("forbidden", { status: 403 });
  }
  const update = await req.json().catch(() => null);
  const m = update?.message, q = update?.callback_query;
  const chat = m?.chat ?? q?.message?.chat;
  // só conversas privadas com o bot
  if (!chat || chat.type !== "private") return new Response("ok");

  const db = admin();
  // Responde logo ao Telegram e trabalha em segundo plano (consultas e PDFs podem demorar)
  const tarefa = (async () => {
    await registrarComandos().catch(() => {});
    const ctx = await contexto(db, chat.id);
    if (m) await tratarMensagem(ctx, m);
    else if (q) await tratarBotao(ctx, q);
  })().catch(async (e) => {
    console.error(e);
    await enviarTelegram(chat.id, "Ocorreu um erro ao processar o pedido. Tente de novo em instantes.").catch(() => {});
  });
  if (!emSegundoPlano(tarefa)) await tarefa;
  return new Response("ok");
});
