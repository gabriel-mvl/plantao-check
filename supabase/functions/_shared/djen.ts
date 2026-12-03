// Diário de Justiça Eletrônico Nacional (DJEN) — comunicações processuais
// (intimações, citações, editais) publicadas pelos tribunais.
// API pública: https://comunicaapi.pje.jus.br/api/v1/comunicacao
// Atenção: o serviço recusa acessos de fora do Brasil; por isso as funções
// são chamadas na região sa-east-1 (São Paulo).

export interface Comunicacao {
  id: string;
  data: string;          // AAAA-MM-DD
  tipo: string;          // Intimação, Citação, Edital…
  orgao: string | null;
  tribunal: string | null;
  texto: string;         // texto puro, sem HTML
  link: string | null;
}

function textoPuro(html: unknown): string {
  return String(html ?? "")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

export async function consultarDJEN(numero: string, dias = 30, timeoutMs = 30_000): Promise<Comunicacao[]> {
  const fim = new Date();
  const inicio = new Date(fim.getTime() - dias * 86_400_000);
  const url = new URL("https://comunicaapi.pje.jus.br/api/v1/comunicacao");
  url.searchParams.set("numeroProcesso", numero);
  url.searchParams.set("dataDisponibilizacaoInicio", iso(inicio));
  url.searchParams.set("dataDisponibilizacaoFim", iso(fim));
  url.searchParams.set("pagina", "1");
  url.searchParams.set("itensPorPagina", "50");

  const resp = await fetch(url, { headers: { "Accept": "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  if (resp.status === 403) throw new Error("DJEN recusou o acesso (HTTP 403). A função precisa rodar no Brasil (região sa-east-1).");
  if (!resp.ok) throw new Error(`DJEN respondeu HTTP ${resp.status}`);
  const json = await resp.json();
  // deno-lint-ignore no-explicit-any
  const itens: any[] = Array.isArray(json?.items) ? json.items : Array.isArray(json?.data) ? json.data : [];
  return itens.map((it) => ({
    id: String(it.id ?? it.hash ?? it.numeroComunicacao ?? `${it.data_disponibilizacao}-${it.tipoComunicacao}`),
    data: String(it.data_disponibilizacao ?? it.datadisponibilizacao ?? "").slice(0, 10),
    tipo: String(it.tipoComunicacao ?? it.tipo_comunicacao ?? "Comunicação"),
    orgao: it.nomeOrgao ?? it.nome_orgao ?? null,
    tribunal: it.siglaTribunal ?? it.sigla_tribunal ?? null,
    texto: textoPuro(it.texto),
    link: it.link ?? null,
  })).sort((a, b) => a.data.localeCompare(b.data));
}
