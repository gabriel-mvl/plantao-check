// Ferramentas de investigação digital pelo bot: IP/domínio/e-mail, pesquisa OSINT e análise de mídia.
import { consultarRede, ErroConsulta, normalizarAlvo } from "../_shared/rede.ts";
import { relatorioContas, relatorioMidia, relatorioRede, relatorioUsuario } from "../_shared/relatorios.ts";
import { categoriaUsuario, normalizarUsuario, TOTAL_SITES_USUARIO, USUARIO_RE, verificarUsuario } from "../_shared/usuario.ts";
import { categoria, detalhesTexto, EMAIL_RE, TOTAL_SITES, verificarContas } from "../_shared/contas.ts";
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
      ...(r.tipo === "email" ? [[{ text: "📧 Contas vinculadas a este e-mail", callback_data: "c:email" }]] : []),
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
    ...(tp === "email" ? [[{ text: "📧 Contas vinculadas a este e-mail", callback_data: "c:email" }]] : []),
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

/* ── Contas vinculadas a e-mail (motor portado do MailAccess) ── */
const usosContas = new Map<string, number[]>();
function contasNoLimite(id: string): boolean {
  const agora = Date.now(), lista = (usosContas.get(id) ?? []).filter((t) => agora - t < 600_000);
  if (lista.length >= 8) { usosContas.set(id, lista); return false; }
  lista.push(agora); usosContas.set(id, lista); return true;
}

const LIMITE_MSG = "Limite de 8 verificações (e-mail ou usuário) a cada 10 minutos. Aguarde um pouco.";

export async function contasBot(ctx: Ctx, termo: string, msgId?: number) {
  const email = termo.trim().split(/\s+/)[0] ?? "";
  if (!EMAIL_RE.test(email)) {
    await enviarTelegram(ctx.chatId, "Envie um e-mail válido. Exemplo:\n<code>/contas nome@provedor.com</code>");
    return;
  }
  if (!contasNoLimite(String(ctx.userId))) {
    await enviarTelegram(ctx.chatId, LIMITE_MSG);
    return;
  }
  await enviarTelegram(ctx.chatId, `🔎 Verificando <code>${escHtml(email)}</code> em ${TOTAL_SITES} sites, vazamentos e perfis públicos… leva cerca de 20 segundos.\n<i>O titular não recebe aviso.</i>`, undefined, msgId);
  await digitando(ctx.chatId);
  const r = await verificarContas(email);
  const enc = r.sites.filter((s) => s.veredito === "encontrado");
  const nao = r.sites.filter((s) => s.veredito === "nao").length;
  const inc = r.sites.length - enc.length - nao;
  const porCat = new Map<string, string[]>();
  for (const s of enc) {
    const d = detalhesTexto(s.detalhes, ", ");
    porCat.set(categoria(s.categoria), [...(porCat.get(categoria(s.categoria)) ?? []), escHtml(s.dominio) + (d ? ` (${escHtml(d)})` : "")]);
  }
  const partes = [`<b>Contas vinculadas a</b> <code>${escHtml(email)}</code>`];
  if (r.dominio) partes.push(`Provedor do e-mail: ${escHtml(r.dominio.provedor)}${r.dominio.descartavel ? " — ⚠️ <b>e-mail descartável</b>" : ""}`);
  partes.push(`\n<b>${enc.length}</b> cadastros encontrados em ${r.sites.length} sites (${nao} sem cadastro, ${inc} sem resposta conclusiva).`);
  if (enc.length) partes.push([...porCat].sort((a, b) => b[1].length - a[1].length).map(([c, l]) => `<b>${escHtml(c)}:</b> ${l.join(", ")}`).join("\n"));
  for (const a of r.achados) {
    const icone = a.grau === "alerta" ? "⚠️" : "✅";
    const itens = a.itens.filter(([k]) => k !== "Foto").map(([k, v]) => `${escHtml(k)}: ${escHtml(v)}`).join(" · ");
    const lista = a.lista?.length ? "\n" + (a.modulo === "xposedornot" ? escHtml(a.lista.slice(0, 25).join(", ")) + (a.lista.length > 25 ? ` e mais ${a.lista.length - 25}` : "") : a.lista.slice(0, 3).map((x) => "• " + escHtml(x)).join("\n")) : "";
    partes.push(`\n${icone} <b>${escHtml(a.titulo)}</b>${a.url ? ` — ${escHtml(a.url)}` : ""}\n${itens}${lista}`);
  }
  if (r.falhas.length) partes.push(`\n<i>Fontes indisponíveis: ${escHtml(r.falhas.join(", "))}.</i>`);
  partes.push("\n<i>Cadastro encontrado indica que o e-mail foi usado para criar a conta, não quem a usa. Para dados cadastrais e registros de acesso, use a requisição formal à plataforma.</i>");
  let texto = partes.join("\n");
  if (texto.length > 4000) texto = texto.slice(0, 3950) + "…\n<i>(lista completa no PDF)</i>";
  await enviarTelegram(ctx.chatId, texto, [[{ text: "Ver no app", url: `${APP_URL}app.html#/osint/contas?email=${encodeURIComponent(email)}` }]]);
  await digitando(ctx.chatId, "upload_document");
  const pdf = await relatorioContas(r, await usuarioRelatorio(ctx));
  await enviarDocumento(ctx.chatId, nomeArquivoData("contas-" + email.replace(/[^\w.@-]/g, "_")), pdf, `Relatório de contas vinculadas a <b>${escHtml(email)}</b>.`);
}

/* ── Perfis por nome de usuário (base do Maigret) ─────────── */
export async function usuarioBot(ctx: Ctx, termo: string, msgId?: number) {
  const usuario = normalizarUsuario(termo.trim().split(/\s+/)[0] ?? "");
  if (!USUARIO_RE.test(usuario)) {
    await enviarTelegram(ctx.chatId, "Envie um nome de usuário (apelido), sem espaços. Exemplo:\n<code>/usuario joao.silva88</code>");
    return;
  }
  if (!contasNoLimite(String(ctx.userId))) { await enviarTelegram(ctx.chatId, LIMITE_MSG); return; }
  await enviarTelegram(ctx.chatId, `🔎 Procurando o usuário <code>${escHtml(usuario)}</code> em ${TOTAL_SITES_USUARIO} sites… leva de 30 a 60 segundos.\n<i>O titular não recebe aviso.</i>`, undefined, msgId);
  await digitando(ctx.chatId);
  const r = await verificarUsuario(usuario);
  const enc = r.sites.filter((s) => s.veredito === "encontrado");
  const nao = r.sites.filter((s) => s.veredito === "nao").length;
  const inc = r.sites.filter((s) => s.veredito === "inconclusivo" || s.veredito === "nao_verificado").length;
  const grupos = new Map<string, string[]>();
  for (const s of enc.sort((a, b) => a.nome.localeCompare(b.nome))) {
    const g = s.br ? "Sites brasileiros" : categoriaUsuario(s.tags);
    grupos.set(g, [...(grupos.get(g) ?? []), `<a href="${escHtml(s.url)}">${escHtml(s.nome)}</a>`]);
  }
  const partes = [`<b>Perfis do usuário</b> <code>${escHtml(usuario)}</code>`, `\n<b>${enc.length}</b> perfis encontrados em ${r.sites.length} sites (${nao} sem perfil, ${inc} sem resposta conclusiva).`];
  if (enc.length) {
    partes.push([...grupos].sort((a, b) => (a[0] === "Sites brasileiros" ? -1 : b[0] === "Sites brasileiros" ? 1 : b[1].length - a[1].length))
      .map(([g, l]) => `<b>${escHtml(g)}:</b> ${l.join(", ")}`).join("\n"));
  }
  partes.push("\n<i>Mesmo apelido não quer dizer mesma pessoa: confira foto, nome e contatos de cada perfil. Em investigação sigilosa, não acesse os perfis com conta pessoal.</i>");
  let texto = partes.join("\n");
  if (texto.length > 4000) texto = texto.slice(0, texto.lastIndexOf("</a>", 3900) + 4) + "…\n<i>(lista completa no PDF)</i>";
  await enviarTelegram(ctx.chatId, texto, [[{ text: "Ver no app", url: `${APP_URL}app.html#/osint/usuario?u=${encodeURIComponent(usuario)}` }]]);
  await digitando(ctx.chatId, "upload_document");
  const pdf = await relatorioUsuario(r, await usuarioRelatorio(ctx));
  await enviarDocumento(ctx.chatId, nomeArquivoData("usuario-" + usuario.replace(/[^\w.-]/g, "_")), pdf, `Relatório de perfis do usuário <b>${escHtml(usuario)}</b>.`);
}

/* ── Telefone: análise do número ──────────────────────────── */
export function analisarTelefone(bruto: string) {
  let d = String(bruto || "").replace(/\D/g, "");
  if (/^\s*\+(?!\s*55)/.test(bruto) || /^(0[3589]00|[34]00\d)/.test(d)) return null; // internacional ou não geográfico
  d = d.replace(/^(?:00)?55(?=\d{10,11}$)/, "").replace(/^0(?:\d{2})?(?=\d{10,11}$)/, "");
  if (!/^\d{10,11}$/.test(d)) return null;
  const ddd = d.slice(0, 2), num = d.slice(2);
  const tipo = num.length === 9 && num[0] === "9" ? "Celular" : num.length === 8 && /[2-5]/.test(num[0]) ? "Fixo" : num.length === 8 ? "Celular sem o 9 inicial (formato antigo)" : "Formato incomum";
  const fmt = num.length === 9 ? `${num.slice(0, 5)}-${num.slice(5)}` : `${num.slice(0, 4)}-${num.slice(4)}`;
  return { ddd, num, tipo, nacional: `(${ddd}) ${fmt}`, e164: `+55${ddd}${num}` };
}

const MINUSC = new Set(["de", "da", "do", "das", "dos", "e", "d"]);
function nomeCidade(c: string): string {
  return c.toLowerCase().replace(/[\p{L}']+/gu, (w, i: number) => (i > 0 && MINUSC.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)));
}

export async function telefoneBot(ctx: Ctx, termo: string, msgId?: number) {
  const a = analisarTelefone(termo);
  if (!a) { await enviarTelegram(ctx.chatId, "Envie um número brasileiro com DDD. Exemplo:\n<code>/telefone (11) 91234-5678</code>\n<i>Números 0800/4004 e estrangeiros não são analisados.</i>"); return; }
  await digitando(ctx.chatId);
  let regiao = "não consultada";
  try {
    const r = await fetch(`https://brasilapi.com.br/api/ddd/v1/${a.ddd}`, { signal: AbortSignal.timeout(8000) });
    const j = r.ok ? await r.json() : null;
    if (j?.state) {
      const c: string[] = (j.cities ?? []).map(nomeCidade).sort((x: string, y: string) => x.localeCompare(y, "pt"));
      regiao = `${j.state} — ${c.length} municípios (${c.slice(0, 8).join(", ")}${c.length > 8 ? "…" : ""})`;
    } else if (r.status === 404) regiao = "DDD inexistente";
  } catch { /* região é complemento */ }
  const links = (osintLinks("telefone", a.ddd + a.num) as { nome: string; url: string }[]);
  const texto =
    `<b>Telefone</b> <code>${escHtml(a.nacional)}</code>\n` +
    `<b>Formato internacional:</b> ${escHtml(a.e164)}\n<b>Tipo de linha:</b> ${escHtml(a.tipo)}\n<b>DDD ${a.ddd}:</b> ${escHtml(regiao)}\n\n` +
    "ℹ️ O DDD indica onde a linha foi habilitada, não onde a pessoa está. Com a portabilidade, o prefixo também não indica a operadora: confira na consulta da ABR Telecom.\n\n" +
    "<b>Pesquisas</b>\n" + links.map((l) => `• <a href="${escHtml(l.url)}">${escHtml(l.nome)}</a>`).join("\n") +
    "\n\n<i>Dados do titular (nome, CPF, filiação, endereço): ofício à operadora, gerado no app.</i>";
  await enviarTelegram(ctx.chatId, texto, [
    [{ text: "📡 Operadora atual (ABR Telecom)", url: "https://consultanumero.abrtelecom.com.br/consultanumero/consulta/consultaSituacaoAtualCtg" }],
    [{ text: "💬 Abrir no WhatsApp", url: `https://wa.me/${a.e164.slice(1)}` }],
    [{ text: "📝 Ofício à operadora no app", url: `${APP_URL}app.html#/osint/telefone?n=${encodeURIComponent(a.e164)}` }],
  ], msgId);
}
