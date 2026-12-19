// Tipos e utilidades do bot.
import type { SupabaseClient } from "npm:@supabase/supabase-js@^2.49.4";
import type { Teclado } from "../_shared/telegram.ts";
import type { Usuario } from "../_shared/relatorios.ts";

// deno-lint-ignore no-explicit-any
export type Msg = any;

export interface Ctx {
  db: SupabaseClient;
  chatId: number;
  userId: string | null; // usuário do app vinculado a este chat
}

export const APP_URL = Deno.env.get("APP_URL") || "https://gabriel-mvl.github.io/plantao-check/";

// Textos dos pedidos com "responder" (force_reply): a resposta do usuário é reconhecida por eles.
export const PEDIR = {
  rede: "Envie o IP, domínio ou e-mail a consultar:",
  osint: "Envie o termo da pesquisa (nome, @usuário, e-mail, telefone, CNPJ, domínio, IP ou carteira):",
  contas: "Envie o e-mail para verificar em quais sites tem cadastro:",
  usuario: "Envie o nome de usuário (apelido) para procurar perfis:",
  telefone: "Envie o número de telefone com DDD:",
  processo: "Envie o número do processo (CNJ) e, se quiser, um apelido depois do número:",
};

export const MENU: Teclado = [
  [{ text: "📋 Meus processos", callback_data: "p:l" }, { text: "➕ Acompanhar processo", callback_data: "m:processo" }],
  [{ text: "🌐 IP, domínio ou e-mail", callback_data: "m:rede" }, { text: "🔎 Pesquisa OSINT", callback_data: "m:osint" }],
  [{ text: "📧 Contas vinculadas a e-mail", callback_data: "m:contas" }, { text: "🖼 Analisar foto ou vídeo", callback_data: "m:midia" }],
  [{ text: "👤 Perfis por nome de usuário", callback_data: "m:usuario" }, { text: "📱 Telefone", callback_data: "m:telefone" }],
  [{ text: "❓ Ajuda", callback_data: "m:ajuda" }],
  [{ text: "Abrir o PlantãoCheck", url: APP_URL + "app.html" }],
];

export const COMANDOS = [
  { command: "menu", description: "Menu principal" },
  { command: "processos", description: "Processos monitorados" },
  { command: "acompanhar", description: "Acompanhar um processo: /acompanhar número [apelido]" },
  { command: "ip", description: "Consultar IP, domínio ou e-mail" },
  { command: "contas", description: "Em quais sites um e-mail tem cadastro" },
  { command: "usuario", description: "Em quais sites um nome de usuário tem perfil" },
  { command: "telefone", description: "Analisar número e gerar ofício à operadora" },
  { command: "buscar", description: "Pesquisa OSINT rápida" },
  { command: "midia", description: "Analisar foto ou vídeo (envie como arquivo)" },
  { command: "ajuda", description: "Como usar o bot" },
  { command: "desconectar", description: "Parar de receber alertas neste chat" },
];

export const AJUDA =
  "<b>PlantãoCheck no Telegram</b>\n\n" +
  "<b>Processos</b>\n" +
  "• /processos — lista, últimas movimentações, verificar agora, pausar ou remover\n" +
  "• /acompanhar <i>número</i> <i>apelido</i> — cadastra um processo (ou só envie o número)\n" +
  "• Novas movimentações e intimações chegam aqui automaticamente\n\n" +
  "<b>Investigação digital</b>\n" +
  "• /ip <i>IP, domínio ou e-mail</i> — titular, CNPJ, contato de abuso, hospedagem e relatório em PDF com fontes e QR code\n" +
  "• /contas <i>e-mail</i> — em quais de ~200 sites o e-mail tem cadastro, vazamentos e infostealer, com relatório em PDF\n" +
  "• /usuario <i>apelido</i> — em quais de ~650 sites o nome de usuário tem perfil (base do Maigret), com relatório em PDF\n" +
  "• /telefone <i>número</i> — DDD, região, tipo de linha, pesquisas e ofício de dados cadastrais à operadora\n" +
  "• /buscar <i>termo</i> — links prontos de pesquisa em fontes abertas\n" +
  "• Envie uma foto ou vídeo <b>como arquivo</b> (📎 → Arquivo) — hash SHA-256, data, aparelho, GPS e sinais de IA\n\n" +
  "Dica: você também pode só colar o IP, o domínio, o e-mail, o telefone, o @usuário ou o número do processo, sem comando.\n\n" +
  "<i>As consultas usam fontes públicas. Os termos pesquisados e os arquivos passam pelos servidores do Telegram; avalie o sigilo do caso.</i>";

/** Dados do usuário para cabeçalho e assinatura dos relatórios. */
export async function usuarioRelatorio(ctx: Ctx): Promise<Usuario> {
  const { data } = await ctx.db.from("perfis").select("nome, cargo, departamento, unidade_nome, unidade_div").eq("user_id", ctx.userId!).maybeSingle();
  return { nome: data?.nome ?? null, cargo: data?.cargo ?? null, departamento: data?.departamento ?? null, unidade_nome: data?.unidade_nome ?? null, unidade_div: data?.unidade_div ?? null };
}

/** Tira o comando do começo do texto ("/ip 1.2.3.4" → "1.2.3.4"). */
export function semComando(texto: string): string {
  return String(texto || "").replace(/^\/\w+(@\w+)?\s*/, "").trim();
}

export function nomeArquivoData(prefixo: string): string {
  const d = new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(/[: ]/g, "-").slice(0, 16);
  return `${prefixo}-${d}.pdf`;
}
