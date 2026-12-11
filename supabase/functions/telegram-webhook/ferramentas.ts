// Ferramentas de investigação digital pelo bot: IP/domínio/e-mail, pesquisa OSINT e análise de mídia.
import { consultarRede, ErroConsulta, normalizarAlvo } from "../_shared/rede.ts";
import { relatorioMidia, relatorioRede } from "../_shared/relatorios.ts";
import { analisarMidia } from "../_shared/midia.ts";
import { OSINT_BUSCAS, osintLinks } from "../_shared/gerado/osint.js";
import { baixarArquivo, digitando, enviarDocumento, enviarTelegram, escHtml, type Teclado } from "../_shared/telegram.ts";
import { APP_URL, type Ctx, type Msg, nomeArquivoData, usuarioRelatorio } from "./comum.ts";

const LIMITE_ARQUIVO = 20 * 1048576; // limite de download da Bot API

/* ── IP, domínio e e-mail ─────────────────────────────────── */
export async function consultarRedeBot(ctx: Ctx, termo: string, msgId?: number) {
  if (!normalizarAlvo(termo)) {
    await enviarTelegram(ctx.chatId, "Não reconheci um IP, domínio ou e-mail. Exemplos:\n<code>/ip 177.33.10.20</code>\n<code>/ip golpe.com.br</code>\n<code>/ip nome@provedor.com</code>");
    return;
  }
  await digitando(ctx.chatId);
  try {
    const r = await consultarRede(termo);
    const texto =
      `<b>${escHtml(r.titulo)}</b>\n<i>${escHtml(r.subtitulo)}</i>\n\n` +
      r.pares.map(([k, v]) => `<b>${escHtml(k)}:</b> ${escHtml(v)}`).join("\n") +
      (r.avisos.length ? "\n\n" + r.avisos.map((a) => `⚠️ ${escHtml(a)}`).join("\n") : "") +
      `\n\n<i>Fontes: ${escHtml(r.fontes.map((f) => f.rotulo.split(" — ")[0]).filter((v, i, a) => a.indexOf(v) === i).join(", "))}. Consulta em ${escHtml(r.consultadoEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }))}.</i>`;
    const teclado: Teclado = [
      [{ text: "📄 Relatório em PDF", callback_data: "r:pdf" }, ...(r.tipo !== "ip" && r.pares.find(([k]) => k === "IP do site") ? [{ text: "🌐 Consultar o IP do site", callback_data: "r:ipsite" }] : [])],
      [{ text: "Ofício e representação no app", url: APP_URL + "app.html#/digital/provedor" }],
      ...r.conferir.map((c) => [{ text: `Conferir: ${c.rotulo}`, url: c.url }]),
    ];
    await enviarTelegram(ctx.chatId, texto, teclado, msgId);
  } catch (e) {
    await enviarTelegram(ctx.chatId, e instanceof ErroConsulta ? escHtml(e.message) : "Não foi possível consultar agora. Tente de novo em instantes.");
    if (!(e instanceof ErroConsulta)) console.error(e);
  }
}

export async function pdfRede(ctx: Ctx, termo: string) {
  await digitando(ctx.chatId, "upload_document");
  try {
    const r = await consultarRede(termo);
    const pdf = await relatorioRede(r, await usuarioRelatorio(ctx));
    await enviarDocumento(ctx.chatId, nomeArquivoData("consulta-" + r.alvo.replace(/[^\w.@-]/g, "_")), pdf,
      "Relatório com fontes, SHA-256 das respostas e QR codes de conferência. A consulta foi refeita agora; o horário está no relatório.");
  } catch (e) {
    await enviarTelegram(ctx.chatId, e instanceof ErroConsulta ? escHtml(e.message) : "Não foi possível gerar o relatório agora.");
    if (!(e instanceof ErroConsulta)) console.error(e);
  }
}

/* ── Pesquisa OSINT ───────────────────────────────────────── */
const ROTULOS: Record<string, string> = { nome: "Nome", usuario: "Usuário", email: "E-mail", telefone: "Telefone", cnpj: "CNPJ", dominio: "Domínio", ip: "IP", cripto: "Cripto" };

export function detectarTipoOsint(t: string): string {
  const s = t.trim(), d = s.replace(/\D/g, "");
  if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s)) return "email";
  if (/^@[\w.]{2,}$/.test(s)) return "usuario";
  const alvo = normalizarAlvo(s);
  if (alvo?.tipo === "ip") return "ip";
  if (/^(bc1|[13])[a-km-zA-HJ-NP-Z1-9]{25,62}$|^0x[a-fA-F0-9]{40}$|^T[a-km-zA-HJ-NP-Z1-9]{33}$/.test(s)) return "cripto";
  if (/^[\d./-]+$/.test(s) && d.length === 14) return "cnpj";
  if (/^[\d\s()+.-]+$/.test(s) && d.length >= 10 && d.length <= 13) return "telefone";
  if (alvo?.tipo === "dominio" && !/\s/.test(s)) return "dominio";
  if (/^[\w.]{3,30}$/.test(s) && !/\s/.test(s) && /\d|_|\./.test(s)) return "usuario";
  return "nome";
}

export async function osintBot(ctx: Ctx, termo: string, tipo?: string, msgId?: number) {
  const t = termo.trim();
  if (!t) { await enviarTelegram(ctx.chatId, "Envie o termo depois do comando, por exemplo:\n<code>/buscar João da Silva Souza</code>\n<code>/buscar @usuario</code>\n<code>/buscar (11) 91234-5678</code>"); return; }
  const tp = tipo && (OSINT_BUSCAS as Record<string, unknown>)[tipo] ? tipo : detectarTipoOsint(t);
  const links = osintLinks(tp, t) as { nome: string; url: string }[];
  const texto = `<b>Pesquisa OSINT — ${escHtml(ROTULOS[tp] ?? tp)}</b>\n<code>${escHtml(t)}</code>\n\n` +
    links.map((l) => `• <a href="${escHtml(l.url)}">${escHtml(l.nome)}</a>`).join("\n") +
    "\n\n<i>Os links abrem sites de terceiros, que podem registrar o termo pesquisado. Em investigação sigilosa, não acesse perfis do alvo com conta pessoal.</i>";
  const outros = Object.keys(ROTULOS).filter((k) => k !== tp && ["nome", "usuario", "email", "telefone", "cnpj", "dominio"].includes(k)).slice(0, 4);
  const teclado: Teclado = [
    outros.map((k) => ({ text: `Pesquisar como ${ROTULOS[k]}`, callback_data: `o:${k}` })).slice(0, 2),
    outros.map((k) => ({ text: `Pesquisar como ${ROTULOS[k]}`, callback_data: `o:${k}` })).slice(2, 4),
    ...((tp === "ip" || tp === "dominio" || tp === "email") ? [[{ text: "🌐 Consultar titular e provedor", callback_data: "r:rede" }]] : []),
  ].filter((l) => l.length);
  await enviarTelegram(ctx.chatId, texto, teclado, msgId);
}

/* ── Foto ou vídeo ────────────────────────────────────────── */
function arquivoDaMensagem(m: Msg): { fileId: string; nome: string; mime: string; tamanho: number } | null {
  if (m?.document) return { fileId: m.document.file_id, nome: m.document.file_name || "arquivo", mime: m.document.mime_type || "", tamanho: m.document.file_size || 0 };
  return null;
}

export async function midiaBot(ctx: Ctx, m: Msg) {
  if (m.photo || m.video || m.animation) {
    await enviarTelegram(ctx.chatId,
      "O Telegram recomprime fotos e vídeos enviados do jeito normal e <b>apaga os metadados</b>; a análise ficaria errada.\n\n" +
      "Envie de novo <b>como arquivo</b>: toque no 📎, escolha <i>Arquivo</i> (no celular, “Arquivo” → “Galeria”) e selecione a foto ou o vídeo.");
    return;
  }
  const a = arquivoDaMensagem(m);
  if (!a) return;
  if (a.tamanho > LIMITE_ARQUIVO) {
    await enviarTelegram(ctx.chatId, "Arquivo acima de 20 MB, limite do Telegram para bots. Use a ferramenta <i>Metadados e sinais de IA</i> no app, que lê o arquivo no próprio aparelho.",
      [[{ text: "Abrir no app", url: APP_URL + "app.html#/digital/metadados" }]]);
    return;
  }
  await digitando(ctx.chatId);
  const bytes = await baixarArquivo(a.fileId);
  if (!bytes) { await enviarTelegram(ctx.chatId, "Não consegui baixar o arquivo do Telegram. Tente de novo."); return; }
  const r = await analisarMidia(bytes, a.nome, a.mime);
  const icone = r.veredito.classe === "danger" ? "🔴" : r.veredito.classe === "warn" ? "🟡" : "⚪";
  const texto =
    `<b>${escHtml(a.nome)}</b>\n<code>SHA-256 ${r.hash}</code>\n\n` +
    `${icone} <b>${escHtml(r.veredito.titulo)}</b>\n` +
    (r.sinais.length ? r.sinais.map((s) => `• ${escHtml(s.texto)}`).join("\n") : `<i>${escHtml(r.veredito.resumo)}</i>`) +
    (r.campos.length ? "\n\n" + r.campos.map(([k, v]) => `<b>${escHtml(k)}:</b> ${escHtml(v)}`).join("\n") : "\n\nNenhum metadado encontrado.") +
    (r.alertas.length ? "\n\n" + r.alertas.map((al) => `${al.nivel === "warn" ? "⚠️" : "ℹ️"} ${escHtml(al.texto)}`).join("\n") : "") +
    "\n\n<i>Análise das marcas gravadas no arquivo; não analisa o conteúdo visual. Em caso relevante, recomenda-se o exame pericial do original.</i>";
  const teclado: Teclado = [
    [{ text: "📄 Relatório em PDF", callback_data: "a:pdf" }],
    ...(r.gps ? [[{ text: "📍 Ver no mapa", url: `https://www.google.com/maps?q=${r.gps.lat},${r.gps.lon}` }]] : []),
  ];
  await enviarTelegram(ctx.chatId, texto, teclado, m.message_id);
}

export async function pdfMidia(ctx: Ctx, original: Msg) {
  const a = arquivoDaMensagem(original);
  if (!a) { await enviarTelegram(ctx.chatId, "Não encontrei o arquivo original. Envie-o de novo como arquivo."); return; }
  await digitando(ctx.chatId, "upload_document");
  const bytes = await baixarArquivo(a.fileId);
  if (!bytes) { await enviarTelegram(ctx.chatId, "Não consegui baixar o arquivo do Telegram. Tente de novo."); return; }
  const r = await analisarMidia(bytes, a.nome, a.mime);
  const pdf = await relatorioMidia(r, await usuarioRelatorio(ctx));
  await enviarDocumento(ctx.chatId, nomeArquivoData("metadados"), pdf, `Relatório de metadados de <b>${escHtml(a.nome)}</b>.`);
}
