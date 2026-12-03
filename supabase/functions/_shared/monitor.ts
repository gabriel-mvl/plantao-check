// Núcleo do monitoramento: consulta DataJud e DJEN, detecta novidades,
// gera resumo por IA, grava os alertas e envia ao Telegram.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@^2.49.4";
import { formatarNumero, siglaTribunal } from "./cnj.ts";
import { consultarDatajud, type DadosProcesso, type Movimento } from "./datajud.ts";
import { consultarDJEN, type Comunicacao } from "./djen.ts";
import { enviarTelegram, escHtml } from "./telegram.ts";
import { resumir } from "./resumo.ts";

export interface Processo {
  id: string;
  user_id: string;
  numero: string;
  apelido: string | null;
  tribunal: string;
  ativo: boolean;
  baseline_em: string | null;
  movimentos_vistos: string[] | null;
  intimacoes_vistas: string[] | null;
  created_at: string;
}

export function admin(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const EMAIL_PERMITIDO = /^[^@\s]+@([a-z0-9-]+\.)*gov\.br$/i;

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function dataHoraBR(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const temHora = /T\d{2}:\d{2}/.test(iso) && !/T00:00:00/.test(iso);
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric",
    ...(temHora ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}
const dataBR = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("/") : dataHoraBR(iso));

function linhaMovimento(m: Movimento): string {
  return `${dataHoraBR(m.dataHora)} — ${m.nome}${m.complementos.length ? ` (${m.complementos.join("; ")})` : ""}`;
}

async function sha(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cabecalho(p: Processo, dados: DadosProcesso | null): string {
  const num = formatarNumero(p.numero);
  const titulo = p.apelido ? `${p.apelido} · ${num}` : num;
  const local = [dados?.tribunal ?? siglaTribunal(p.tribunal), dados?.orgaoJulgador].filter(Boolean).join(" · ");
  return `${titulo}\n${local}`;
}

function contextoProcesso(p: Processo, dados: DadosProcesso | null): string {
  return [
    `Processo ${formatarNumero(p.numero)} — ${dados?.tribunal ?? siglaTribunal(p.tribunal)}`,
    dados?.classe ? `Classe: ${dados.classe}` : "",
    dados?.orgaoJulgador ? `Órgão julgador: ${dados.orgaoJulgador}` : "",
    dados?.assuntos.length ? `Assuntos: ${dados.assuntos.join("; ")}` : "",
  ].filter(Boolean).join("\n");
}

async function chatDoUsuario(db: SupabaseClient, userId: string): Promise<number | null> {
  const { data } = await db.from("telegram_vinculos").select("chat_id").eq("user_id", userId).maybeSingle();
  return data?.chat_id ?? null;
}

interface NovoAlerta {
  tipo: "movimento" | "intimacao";
  referencia: string;
  titulo: string;
  detalhes: string;
  resumo: string | null;
  link: string | null;
  telegram: string;
}

const RODAPE_DATAJUD = "<i>Fonte: DataJud/CNJ. A base pode ter atraso; confirme no sistema do tribunal.</i>";

async function alertaMovimentos(p: Processo, dados: DadosProcesso, novos: Movimento[]): Promise<NovoAlerta> {
  const listados = novos.slice(-10);
  const linhas = listados.map(linhaMovimento);
  if (novos.length > listados.length) linhas.unshift(`(+${novos.length - listados.length} anteriores)`);
  const recentes = dados.movimentos.slice(-15, -novos.length || undefined).map(linhaMovimento);
  const resumo = await resumir(
    `${contextoProcesso(p, dados)}\n\nMovimentações anteriores (contexto):\n${recentes.join("\n") || "(nenhuma)"}\n\n` +
    `NOVAS movimentações a resumir:\n${linhas.join("\n")}`,
  );
  const titulo = novos.length === 1 ? "Nova movimentação" : `${novos.length} novas movimentações`;
  return {
    tipo: "movimento",
    referencia: await sha(novos.map((m) => m.chave).join("\n")),
    titulo,
    detalhes: linhas.join("\n"),
    resumo,
    link: null,
    telegram: `<b>${titulo}</b>\n${escHtml(cabecalho(p, dados))}\n\n${linhas.map((l) => `• ${escHtml(l)}`).join("\n")}` +
      (resumo ? `\n\n<b>Em resumo:</b> ${escHtml(resumo)}` : "") + `\n\n${RODAPE_DATAJUD}`,
  };
}

async function alertaComunicacao(p: Processo, dados: DadosProcesso | null, c: Comunicacao): Promise<NovoAlerta> {
  const titulo = `${c.tipo || "Comunicação"} publicada no DJEN`;
  const resumo = await resumir(
    `${contextoProcesso(p, dados)}\n\nComunicação publicada no Diário de Justiça Eletrônico Nacional em ${dataBR(c.data)}\n` +
    `Tipo: ${c.tipo}\n${c.orgao ? `Órgão: ${c.orgao}\n` : ""}Texto:\n${c.texto || "(sem texto)"}`,
  );
  const detalhes = [`Publicada em ${dataBR(c.data)}`, c.orgao].filter(Boolean).join(" · ");
  return {
    tipo: "intimacao",
    referencia: c.id,
    titulo,
    detalhes,
    resumo,
    link: c.link,
    telegram: `<b>${escHtml(titulo)}</b>\n${escHtml(cabecalho(p, dados))}\n${escHtml(detalhes)}` +
      (resumo ? `\n\n<b>Em resumo:</b> ${escHtml(resumo)}` : "") +
      (c.link ? `\n\n<a href="${escHtml(c.link)}">Abrir a comunicação</a>` : "") +
      `\n\n<i>Fonte: Diário de Justiça Eletrônico Nacional (DJEN).</i>`,
  };
}

export interface ResultadoVerificacao {
  encontradoDatajud: boolean;
  novosMovimentos: number;
  novasComunicacoes: number;
  erros: string[];
}

/** Verifica um processo. Na primeira leitura só registra o estado atual (sem alertas). */
export async function verificarProcesso(db: SupabaseClient, p: Processo, opcoes: { boasVindas?: boolean } = {}): Promise<ResultadoVerificacao> {
  const erros: string[] = [];
  const agora = new Date().toISOString();

  let dados: DadosProcesso | null = null;
  try {
    dados = await consultarDatajud(p.numero, p.tribunal);
    if (!dados) erros.push("Processo ainda não encontrado no DataJud (a base do CNJ pode levar dias para receber processos novos).");
  } catch (e) {
    erros.push(`DataJud: ${msg(e)}`);
  }

  let comunicacoes: Comunicacao[] | null = null;
  try {
    comunicacoes = await consultarDJEN(p.numero);
  } catch (e) {
    erros.push(`DJEN: ${msg(e)}`);
  }

  const primeiraLeitura = !p.baseline_em;
  const vistosMov = new Set(p.movimentos_vistos ?? []);
  const vistasCom = new Set(p.intimacoes_vistas ?? []);
  const cadastroEm = p.created_at.slice(0, 10);

  const novosMov = dados && !primeiraLeitura ? dados.movimentos.filter((m) => !vistosMov.has(m.chave)) : [];
  // comunicações: só as publicadas a partir do cadastro e ainda não vistas
  const novasCom = (comunicacoes ?? []).filter((c) => !vistasCom.has(c.id) && c.data >= cadastroEm);

  const alertas: NovoAlerta[] = [];
  if (novosMov.length && dados) alertas.push(await alertaMovimentos(p, dados, novosMov));
  for (const c of novasCom.slice(-5)) alertas.push(await alertaComunicacao(p, dados, c));

  const chat = await chatDoUsuario(db, p.user_id);
  for (const a of alertas) {
    const { data: gravado, error } = await db.from("alertas_processo").upsert({
      processo_id: p.id, user_id: p.user_id, tipo: a.tipo, referencia: a.referencia,
      titulo: a.titulo, detalhes: a.detalhes, resumo: a.resumo, link: a.link,
    }, { onConflict: "processo_id,tipo,referencia", ignoreDuplicates: true }).select("id");
    if (error) { erros.push(`Gravar alerta: ${error.message}`); continue; }
    if (!gravado?.length) continue; // já existia
    if (chat && await enviarTelegram(chat, a.telegram)) {
      await db.from("alertas_processo").update({ enviado_telegram: true }).eq("id", gravado[0].id);
    }
  }

  // Mensagem de boas-vindas com a situação atual (só no cadastro)
  if (primeiraLeitura && opcoes.boasVindas && chat) {
    const ultimos = (dados?.movimentos ?? []).slice(-8);
    let situacao: string | null = null;
    if (dados && ultimos.length) {
      situacao = await resumir(`${contextoProcesso(p, dados)}\n\nÚltimas movimentações:\n${ultimos.map(linhaMovimento).join("\n")}\n\nResuma a situação atual do processo.`);
    }
    const ultimo = ultimos.at(-1);
    await enviarTelegram(chat,
      `<b>Processo cadastrado no monitoramento</b>\n${escHtml(cabecalho(p, dados))}` +
      (dados?.classe ? `\n${escHtml(dados.classe)}` : "") +
      (ultimo ? `\n\nÚltima movimentação: ${escHtml(linhaMovimento(ultimo))}` : "\n\nAinda sem dados no DataJud.") +
      (situacao ? `\n\n<b>Situação atual:</b> ${escHtml(situacao)}` : "") +
      `\n\nVocê receberá aqui as novas movimentações e intimações.`);
  }

  // Atualiza o estado do processo
  const atualizacao: Record<string, unknown> = { ultima_verificacao: agora, ultimo_erro: erros.join(" | ") || null };
  if (dados) {
    const chaves = dados.movimentos.map((m) => m.chave);
    atualizacao.movimentos_vistos = [...new Set([...(p.movimentos_vistos ?? []), ...chaves])].slice(-800);
    atualizacao.resumo_atual = {
      tribunal: dados.tribunal,
      classe: dados.classe,
      orgao: dados.orgaoJulgador,
      graus: dados.graus,
      ultimaAtualizacao: dados.ultimaAtualizacao,
      ultimosMovimentos: dados.movimentos.slice(-5).reverse().map((m) => ({ data: m.dataHora, nome: m.nome })),
    };
    // se o processo ainda não estava no DataJud, a 1ª aparição vira a leitura inicial
    if (primeiraLeitura) atualizacao.baseline_em = agora;
  }
  if (comunicacoes) {
    atualizacao.intimacoes_vistas = [...new Set([...(p.intimacoes_vistas ?? []), ...comunicacoes.map((c) => c.id)])].slice(-400);
  }
  const { error } = await db.from("processos_monitorados").update(atualizacao).eq("id", p.id);
  if (error) erros.push(`Atualizar processo: ${error.message}`);

  return { encontradoDatajud: !!dados, novosMovimentos: novosMov.length, novasComunicacoes: novasCom.length, erros };
}
