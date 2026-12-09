// API Pública do DataJud (CNJ) — metadados e movimentos de processos.
// Documentação: https://datajud-wiki.cnj.jus.br/api-publica/
// A chave é pública e pode ser trocada pelo CNJ a qualquer momento:
// atualize o secret DATAJUD_API_KEY sem precisar republicar o código.

const CHAVE_PADRAO = "cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw==";

export interface Movimento {
  chave: string;      // identifica o movimento para não repetir alertas
  dataHora: string;   // ISO
  nome: string;
  complementos: string[];
  grau: string;
}

export interface DadosProcesso {
  tribunal: string;
  graus: string[];
  classe: string | null;
  orgaoJulgador: string | null;
  assuntos: string[];
  ultimaAtualizacao: string | null;
  movimentos: Movimento[]; // ordem cronológica
}

// Datas do DataJud vêm em ISO ou como "AAAAMMDDhhmmss"
export function normalizarData(valor: unknown): string {
  const s = String(valor ?? "");
  const m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4] ?? "00"}:${m[5] ?? "00"}:${m[6] ?? "00"}`;
  return s;
}

// deno-lint-ignore no-explicit-any
function complementos(mov: any): string[] {
  const lista = Array.isArray(mov?.complementosTabelados) ? mov.complementosTabelados : [];
  // deno-lint-ignore no-explicit-any
  return lista.map((c: any) => [c?.nome, c?.descricao ?? c?.valor].filter(Boolean).join(": ")).filter(Boolean);
}

export async function consultarDatajud(numero: string, alias: string, timeoutMs = 100_000): Promise<DadosProcesso | null> {
  const chave = Deno.env.get("DATAJUD_API_KEY") || CHAVE_PADRAO;
  const pedir = () => fetch(`https://api-publica.datajud.cnj.jus.br/api_publica_${alias}/_search`, {
    method: "POST",
    headers: { "Authorization": `APIKey ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ size: 10, query: { match: { numeroProcesso: numero } } }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const inicio = Date.now();
  let resp = await pedir();
  // nova tentativa só se a primeira foi rápida (o tempo total da função é limitado)
  if ((resp.status === 429 || resp.status >= 500) && Date.now() - inicio < 30_000) {
    // limite de requisições da chave pública ou instabilidade: uma nova tentativa após uma pausa
    await resp.body?.cancel();
    await new Promise((r) => setTimeout(r, 8_000));
    resp = await pedir();
  }
  if (resp.status === 504) throw new Error("o servidor do CNJ não respondeu a tempo (HTTP 504). Nova tentativa automática na próxima rodada.");
  if (resp.status === 429) throw new Error("limite de consultas do CNJ atingido (HTTP 429); nova tentativa na próxima rodada");
  if (!resp.ok) throw new Error(`DataJud respondeu HTTP ${resp.status}`);
  const json = await resp.json();
  // deno-lint-ignore no-explicit-any
  const registros: any[] = (json?.hits?.hits ?? []).map((h: any) => h._source).filter(Boolean);
  if (!registros.length) return null;

  // O mesmo processo pode ter um registro por grau (1º grau, recurso…): junta tudo
  const movimentos = new Map<string, Movimento>();
  for (const r of registros) {
    for (const m of r.movimentos ?? []) {
      const dataHora = normalizarData(m.dataHora);
      const chave = `${r.grau ?? ""}|${dataHora}|${m.codigo ?? ""}|${m.nome ?? ""}`;
      movimentos.set(chave, { chave, dataHora, nome: String(m.nome ?? "Movimentação"), complementos: complementos(m), grau: String(r.grau ?? "") });
    }
  }
  const principal = [...registros].sort((a, b) =>
    String(b.dataHoraUltimaAtualizacao ?? "").localeCompare(String(a.dataHoraUltimaAtualizacao ?? "")))[0];
  return {
    tribunal: String(principal.tribunal ?? alias.toUpperCase()),
    graus: [...new Set(registros.map((r) => String(r.grau ?? "")).filter(Boolean))],
    classe: principal.classe?.nome ?? null,
    orgaoJulgador: principal.orgaoJulgador?.nome ?? null,
    // deno-lint-ignore no-explicit-any
    assuntos: (principal.assuntos ?? []).map((a: any) => a?.nome).filter(Boolean),
    ultimaAtualizacao: principal.dataHoraUltimaAtualizacao ? normalizarData(principal.dataHoraUltimaAtualizacao) : null,
    movimentos: [...movimentos.values()].sort((a, b) => a.dataHora.localeCompare(b.dataHora)),
  };
}
