// Processos pelo bot: listar, detalhar, verificar agora, pausar/retomar, remover e cadastrar.
import { formatarNumero, siglaTribunal } from "../_shared/cnj.ts";
import { emSegundoPlano, validarNumero } from "../_shared/cadastro.ts";
import { dataHoraBR, EMAIL_PERMITIDO, type Processo, verificarProcesso } from "../_shared/monitor.ts";
import { editarMensagem, enviarTelegram, escHtml, type Teclado } from "../_shared/telegram.ts";
import type { Ctx } from "./comum.ts";

const CAMPOS = "id, numero, apelido, tribunal, ativo, ultima_verificacao, ultimo_erro, resumo_atual, baseline_em, created_at";

function rotulo(p: { apelido: string | null; numero: string }): string {
  return p.apelido ? `${p.apelido} · ${formatarNumero(p.numero)}` : formatarNumero(p.numero);
}

/** Lista os processos com um botão para cada. Edita a mensagem quando vier de um botão. */
export async function listarProcessos(ctx: Ctx, editar?: number) {
  const { data: procs } = await ctx.db.from("processos_monitorados").select(CAMPOS).eq("user_id", ctx.userId!).order("created_at");
  const lista = procs ?? [];
  const texto = lista.length
    ? `<b>Processos monitorados (${lista.length})</b>\nToque em um processo para ver as últimas movimentações e as opções.`
    : "Nenhum processo cadastrado.\nEnvie o número do processo (CNJ) ou use /acompanhar <i>número</i>.";
  const teclado: Teclado = lista.map((p) => [{ text: `${p.ativo ? "" : "⏸ "}${rotulo(p)}`.slice(0, 60), callback_data: `p:v:${p.id}` }]);
  teclado.push([{ text: "➕ Acompanhar processo", callback_data: "m:processo" }, { text: "« Menu", callback_data: "m:menu" }]);
  if (editar) await editarMensagem(ctx.chatId, editar, texto, teclado);
  else await enviarTelegram(ctx.chatId, texto, teclado);
}

async function obter(ctx: Ctx, id: string) {
  const { data } = await ctx.db.from("processos_monitorados").select(CAMPOS).eq("id", id).eq("user_id", ctx.userId!).maybeSingle();
  return data;
}

export async function detalharProcesso(ctx: Ctx, id: string, editar?: number) {
  const p = await obter(ctx, id);
  if (!p) return listarProcessos(ctx, editar);
  const r = p.resumo_atual ?? {};
  const local = [r.tribunal ?? siglaTribunal(p.tribunal), r.orgao].filter(Boolean).join(" · ");
  const movs = (r.ultimosMovimentos ?? []) as { data: string; nome: string }[];
  const { data: alertas } = await ctx.db.from("alertas_processo").select("titulo, resumo, created_at").eq("processo_id", id).order("created_at", { ascending: false }).limit(1);
  const ultimoAlerta = alertas?.[0];
  const texto =
    `<b>${escHtml(rotulo(p))}</b>\n${escHtml(local)}${r.classe ? `\n${escHtml(r.classe)}` : ""}\n` +
    `Situação: ${p.ativo ? "monitorando" : "⏸ pausado"}\n` +
    (movs.length ? `\n<b>Últimas movimentações</b>\n${movs.map((m) => `• ${escHtml(dataHoraBR(m.data))} — ${escHtml(m.nome)}`).join("\n")}\n` : "\nAinda sem movimentações no DataJud.\n") +
    (ultimoAlerta ? `\n<b>Último alerta</b> (${escHtml(dataHoraBR(ultimoAlerta.created_at))}): ${escHtml(ultimoAlerta.titulo)}${ultimoAlerta.resumo ? ` — ${escHtml(ultimoAlerta.resumo)}` : ""}\n` : "") +
    `\nÚltima verificação: ${p.ultima_verificacao ? escHtml(dataHoraBR(p.ultima_verificacao)) : "ainda não verificado"}` +
    (p.ultimo_erro ? `\n⚠️ ${escHtml(p.ultimo_erro)}` : "") +
    `\n\n<i>Fonte: DataJud/CNJ e DJEN. A base pode ter atraso; confirme no sistema do tribunal.</i>`;
  const teclado: Teclado = [
    [{ text: "🔄 Verificar agora", callback_data: `p:c:${id}` }, { text: p.ativo ? "⏸ Pausar" : "▶️ Retomar", callback_data: `p:a:${id}` }],
    [{ text: "🗑 Remover", callback_data: `p:r:${id}` }, { text: "« Processos", callback_data: "p:l" }],
  ];
  if (editar) await editarMensagem(ctx.chatId, editar, texto, teclado);
  else await enviarTelegram(ctx.chatId, texto, teclado);
}

export async function alternarPausa(ctx: Ctx, id: string, editar: number): Promise<string> {
  const p = await obter(ctx, id);
  if (!p) return "Processo não encontrado.";
  await ctx.db.from("processos_monitorados").update({ ativo: !p.ativo }).eq("id", id).eq("user_id", ctx.userId!);
  await detalharProcesso(ctx, id, editar);
  return p.ativo ? "Monitoramento pausado." : "Monitoramento retomado.";
}

export async function confirmarRemocao(ctx: Ctx, id: string, editar: number) {
  const p = await obter(ctx, id);
  if (!p) return listarProcessos(ctx, editar);
  await editarMensagem(ctx.chatId, editar, `Remover <b>${escHtml(rotulo(p))}</b> do monitoramento?\nOs alertas já recebidos também serão apagados do app.`, [
    [{ text: "Sim, remover", callback_data: `p:R:${id}` }, { text: "Cancelar", callback_data: `p:v:${id}` }],
  ]);
}

export async function remover(ctx: Ctx, id: string, editar: number): Promise<string> {
  await ctx.db.from("processos_monitorados").delete().eq("id", id).eq("user_id", ctx.userId!);
  await listarProcessos(ctx, editar);
  return "Processo removido.";
}

export async function verificarAgora(ctx: Ctx, id: string): Promise<string> {
  const { data: p } = await ctx.db.from("processos_monitorados").select("*").eq("id", id).eq("user_id", ctx.userId!).maybeSingle();
  if (!p) return "Processo não encontrado.";
  const tarefa = (async () => {
    const r = await verificarProcesso(ctx.db, p as Processo, { boasVindas: !p.baseline_em });
    if (!r.novosMovimentos && !r.novasComunicacoes) {
      await enviarTelegram(ctx.chatId,
        `<b>Verificação concluída</b> — ${escHtml(rotulo(p))}\n` +
        (r.erros.length ? `⚠️ ${escHtml(r.erros.join(" | "))}` : "Sem novidades desde a última verificação."),
        [[{ text: "Ver processo", callback_data: `p:v:${id}` }]]);
    }
  })();
  if (!emSegundoPlano(tarefa)) await tarefa;
  return "Verificando… o resultado chega em uma mensagem (pode levar até 2 minutos).";
}

/** Cadastra um processo a partir do texto "número [apelido]". */
export async function acompanhar(ctx: Ctx, texto: string) {
  const m = String(texto).trim().match(/^([\d.\-\s]{20,30})\s*(.*)$/);
  if (!m) {
    await enviarTelegram(ctx.chatId, "Envie o número do processo no padrão CNJ (20 dígitos), por exemplo:\n<code>/acompanhar 1234567-89.2025.8.26.0286 Roubo Centro</code>");
    return;
  }
  const v = validarNumero(m[1]);
  if ("erro" in v) { await enviarTelegram(ctx.chatId, escHtml(v.erro)); return; }
  const apelido = m[2].trim().slice(0, 80) || null;
  const { data: u } = await ctx.db.auth.admin.getUserById(ctx.userId!);
  const email = (u?.user?.email ?? "").toLowerCase();
  if (!EMAIL_PERMITIDO.test(email)) { await enviarTelegram(ctx.chatId, "Sua conta não tem permissão para cadastrar processos."); return; }
  const { data: proc, error } = await ctx.db.from("processos_monitorados").insert({
    user_id: ctx.userId, user_email: email, numero: v.numero, apelido, tribunal: v.alias,
  }).select("*").single();
  if (error) {
    if (error.code === "23505") {
      const { data: ex } = await ctx.db.from("processos_monitorados").select("id").eq("user_id", ctx.userId!).eq("numero", v.numero).maybeSingle();
      await enviarTelegram(ctx.chatId, "Este processo já está na sua lista.", ex ? [[{ text: "Ver processo", callback_data: `p:v:${ex.id}` }]] : undefined);
      return;
    }
    if (/Limite de 30/.test(error.message)) { await enviarTelegram(ctx.chatId, "Limite de 30 processos monitorados atingido. Remova algum em /processos."); return; }
    throw error;
  }
  await enviarTelegram(ctx.chatId, `Cadastrado: <b>${escHtml(rotulo(proc))}</b> (${escHtml(siglaTribunal(v.alias))}).\nConsultando o CNJ… a situação atual chega em seguida.`);
  const tarefa = verificarProcesso(ctx.db, proc as Processo, { boasVindas: true });
  if (!emSegundoPlano(tarefa)) await tarefa;
}
