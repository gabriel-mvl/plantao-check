/* Busca de nome de usuário em centenas de sites.

   Definições de sites e lógica de detecção do Maigret (MIT, soxoj,
   https://github.com/soxoj/maigret), importadas por scripts/importar-maigret.mjs
   para gerado/usuario-sites.json. Como na verificação de e-mail, cada
   "encontrado" passa por prova de controle com um usuário inventado. */
import sitesJson from "./gerado/usuario-sites.json" with { type: "json" };
import { agente, desescapar, lerCorpo, regexPy } from "./contas.ts";

// deno-lint-ignore no-explicit-any
type Def = Record<string, any>;
const SITES: Def[] = (sitesJson as { sites: Def[] }).sites;
export const TOTAL_SITES_USUARIO = SITES.length;
const TIMEOUT_MS = 8000, CONCORRENCIA = 40, MAX_CORPO = 200_000;

export type VereditoUsuario = "encontrado" | "nao" | "inconclusivo" | "nao_aplicavel" | "nao_verificado";
export interface PerfilSite {
  nome: string;
  url: string;
  tags: string[];
  br: boolean;
  veredito: VereditoUsuario;
  status?: number;
  controle?: boolean;
}
export interface ResultadoUsuario {
  usuario: string;
  inicio: string;
  fim: string;
  sites: PerfilSite[];
}
export type EventoUsuario =
  | { tipo: "inicio"; usuario: string; total: number }
  | { tipo: "site"; site: PerfilSite; feitos: number; total: number };

export const USUARIO_RE = /^[\p{L}\p{N}._-]{2,40}$/u;
export function normalizarUsuario(s: string): string {
  return s.trim().replace(/^@+/, "").replace(/^https?:\/\/\S+\/([^/?#]+)\/?$/, "$1");
}

const DESAFIO = /just a moment\.\.\.|cf-chl-|attention required! \| cloudflare|captcha-delivery|px-captcha|_incapsula_resource|ddos-guard/i;
const regexCache = new Map<string, RegExp | null>();

function montar(v: unknown, usuario: string): unknown {
  if (typeof v === "string") return v.split("{username}").join(usuario);
  if (Array.isArray(v)) return v.map((x) => montar(x, usuario));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, montar(x, usuario)]));
  return v;
}

async function sondar(d: Def, usuario: string): Promise<{ v: "hit" | "miss" | "inconclusive"; status?: number }> {
  const url = String(montar(d.p || d.u, usuario));
  const cabecalhos: Record<string, string> = { "User-Agent": agente(), "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8", ...(d.h || {}) };
  let corpo: string | undefined;
  if (d.b !== undefined) {
    corpo = typeof d.b === "string" ? String(montar(d.b, usuario)) : JSON.stringify(montar(d.b, usuario));
    if (!Object.keys(cabecalhos).some((k) => k.toLowerCase() === "content-type")) cabecalhos["Content-Type"] = "application/json";
  }
  const r = await fetch(url, {
    method: d.head ? "HEAD" : String(d.m || (corpo ? "POST" : "GET")).toUpperCase(),
    headers: cabecalhos,
    body: corpo,
    redirect: d.c === "response_url" ? "manual" : "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const status = r.status;
  const texto = d.head ? "" : desescapar(await lerCorpo(r, MAX_CORPO));
  if (d.head) await r.body?.cancel();
  if (status === 429 || status >= 500) return { v: "inconclusive", status };
  if (texto && DESAFIO.test(texto.slice(0, 20000))) return { v: "inconclusive", status };
  for (const marca of Object.keys(d.e || {})) if (texto.includes(marca)) return { v: "inconclusive", status };
  if (d.c === "message") {
    const ps: string[] = d.ps || [], as: string[] = d.as || [];
    if (!texto) return { v: "inconclusive", status };
    const presente = ps.length ? ps.some((x) => texto.includes(x)) : true;
    const ausente = as.some((x) => texto.includes(x));
    return { v: presente && !ausente ? "hit" : "miss", status };
  }
  if (d.c === "response_url") {
    const destino = r.headers.get("location") || "";
    if (d.eu && (destino.includes(d.eu) || r.url.includes(d.eu))) return { v: "miss", status };
    return { v: status >= 200 && status < 300 ? "hit" : "miss", status };
  }
  // status_code
  if (status === 403 && d.i403) return { v: "miss", status };
  return { v: status >= 200 && status < 300 ? "hit" : "miss", status };
}

function usuarioControle(): string {
  return "pc" + Array.from(crypto.getRandomValues(new Uint8Array(11)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
}

async function verificarSite(d: Def, usuario: string): Promise<PerfilSite> {
  const base: PerfilSite = { nome: d.n, url: String(montar(d.u, usuario)), tags: d.t || [], br: !!d.br, veredito: "inconclusivo" };
  if (d.rx) {
    if (!regexCache.has(d.rx)) regexCache.set(d.rx, regexPy(d.rx));
    const re = regexCache.get(d.rx);
    if (re && !re.test(usuario)) return { ...base, veredito: "nao_aplicavel" };
  }
  try {
    const a = await sondar(d, usuario);
    base.status = a.status;
    if (a.v === "miss") return { ...base, veredito: "nao" };
    if (a.v !== "hit") return base;
    const c = await sondar(d, usuarioControle()).catch(() => ({ v: "inconclusive" as const }));
    if (c.v === "hit") return { ...base, controle: true };
    return { ...base, veredito: "encontrado" };
  } catch {
    return base;
  }
}

export async function verificarUsuario(bruto: string, aoEvento: (e: EventoUsuario) => void = () => {}, prazoMs = 90000): Promise<ResultadoUsuario> {
  const usuario = normalizarUsuario(bruto);
  if (!USUARIO_RE.test(usuario)) throw new Error("Nome de usuário inválido.");
  const inicio = new Date(), limite = Date.now() + prazoMs;
  const res: ResultadoUsuario = { usuario, inicio: inicio.toISOString(), fim: "", sites: [] };
  aoEvento({ tipo: "inicio", usuario, total: SITES.length });
  const fila = [...SITES];
  let feitos = 0;
  const trabalhador = async () => {
    for (let d = fila.shift(); d; d = fila.shift()) {
      const s = Date.now() > limite
        ? { nome: d.n, url: String(montar(d.u, usuario)), tags: d.t || [], br: !!d.br, veredito: "nao_verificado" as const }
        : await verificarSite(d, usuario);
      res.sites.push(s);
      aoEvento({ tipo: "site", site: s, feitos: ++feitos, total: SITES.length });
    }
  };
  await Promise.all(Array.from({ length: CONCORRENCIA }, trabalhador));
  res.fim = new Date().toISOString();
  return res;
}

export const TAGS: Record<string, string> = {
  social: "Rede social", video: "Vídeo", streaming: "Vídeo", photo: "Fotos", music: "Música", gaming: "Jogos", coding: "Programação",
  tech: "Tecnologia", forum: "Fórum", discussion: "Fórum", blog: "Blog", news: "Notícias", dating: "Relacionamento", shopping: "Compras",
  finance: "Finanças", crypto: "Cripto", business: "Negócios", professional: "Profissional", education: "Educação", art: "Arte", design: "Design",
  hobby: "Hobby", sport: "Esporte", messaging: "Mensagens", sharing: "Compartilhamento", links: "Links", wiki: "Wiki", porn: "Adulto", adult: "Adulto",
  freelance: "Freelance", review: "Avaliações", auto: "Automóveis", travel: "Viagem", books: "Livros", movies: "Filmes",
};
export function categoriaUsuario(tags: string[]): string {
  for (const t of tags) if (TAGS[t]) return TAGS[t];
  return "Outros";
}
