/* Contas vinculadas a um e-mail.

   Motor de verificação portado do MailAccess (MIT, Katriel Moses,
   https://github.com/KatrielMoses/MailAccess): cada site é descrito em
   gerado/contas-sites.json (gerado por scripts/importar-mailaccess.mjs) e
   consultado como um visitante sem login, nas páginas públicas de cadastro ou
   de entrada. Nenhuma verificação dispara e-mail ao titular.

   Módulos complementares (Gravatar, GitHub, vazamentos, infostealer, chave PGP
   e provedor de e-mail) seguem as mesmas fontes públicas que o MailAccess usa. */
import sitesJson from "./gerado/contas-sites.json" with { type: "json" };
import descartaveisJson from "./gerado/dominios-descartaveis.json" with { type: "json" };

// deno-lint-ignore no-explicit-any
type Def = Record<string, any>;
const SITES: Def[] = (sitesJson as { sites: Def[] }).sites;
export const ORIGEM_SITES = (sitesJson as { _meta: Record<string, unknown> })._meta;
const DESCARTAVEIS = new Set(descartaveisJson as string[]);

export const TOTAL_SITES = SITES.length;
const TIMEOUT_MS = 8000;
const CONCORRENCIA = 20;
const MAX_CORPO = 300_000;

export type Veredito = "encontrado" | "nao" | "inconclusivo" | "limitado" | "erro" | "nao_verificado";
export interface ResultadoSite {
  id: string;
  dominio: string;
  categoria: string;
  fluxo: string;
  veredito: Veredito;
  status?: number;
  detalhes?: Record<string, string>;
  /** Encontrado também para um e-mail aleatório: o site não distingue. */
  controle?: boolean;
}
export type Grau = "confirmado" | "provavel" | "alerta" | "info";
export interface Achado {
  modulo: string;
  titulo: string;
  grau: Grau;
  url?: string;
  itens: [string, string][];
  lista?: string[];
}
export interface Dominio {
  dominio: string;
  mx: string[];
  provedor: string;
  descartavel: boolean;
}
export interface ResultadoContas {
  email: string;
  inicio: string;
  fim: string;
  dominio: Dominio | null;
  sites: ResultadoSite[];
  achados: Achado[];
  falhas: string[];
}
export type Evento =
  | { tipo: "inicio"; email: string; total: number }
  | { tipo: "site"; site: ResultadoSite; feitos: number; total: number }
  | { tipo: "achado"; achado: Achado }
  | { tipo: "dominio"; dominio: Dominio };

export const EMAIL_RE = /^[^\s@<>()",;:]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

// ── Utilidades ───────────────────────────────────────────────
const AGENTES = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
];
export const agente = () => AGENTES[Math.floor(Math.random() * AGENTES.length)];

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function desescapar(s: string): string {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, c: string) => {
    if (c[0] === "#") {
      const n = c[1] === "x" || c[1] === "X" ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      return Number.isFinite(n) && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[c.toLowerCase()] ?? m;
  });
}

function md5(texto: string): string {
  // MD5 compacto (RFC 1321), usado só para o endereço do Gravatar e o marcador {md5}.
  const b = new TextEncoder().encode(texto);
  const n = ((b.length + 8) >> 6) + 1, w = new Uint32Array(n * 16);
  for (let i = 0; i < b.length; i++) w[i >> 2] |= b[i] << ((i % 4) * 8);
  w[b.length >> 2] |= 0x80 << ((b.length % 4) * 8);
  w[n * 16 - 2] = b.length * 8;
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let j = 0; j < w.length; j += 16) {
    let [a, bb, c, d] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      if (i < 16) { f = (bb & c) | (~bb & d); g = i; }
      else if (i < 32) { f = (d & bb) | (~d & c); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = bb ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (bb | ~d); g = (7 * i) % 16; }
      const t = d; d = c; c = bb;
      const x = (a + f + K[i] + w[j + g]) >>> 0, s = R[(i >> 4) * 4 + (i % 4)];
      bb = (bb + ((x << s) | (x >>> (32 - s)))) >>> 0; a = t;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + bb) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  return [a0, b0, c0, d0].map((v) => Array.from({ length: 4 }, (_, i) => ((v >>> (i * 8)) & 255).toString(16).padStart(2, "0")).join("")).join("");
}

/** Lê o corpo até MAX_CORPO bytes (páginas grandes estouram a CPU da função). */
export async function lerCorpo(r: Response, max = MAX_CORPO): Promise<string> {
  if (!r.body) return "";
  const leitor = r.body.getReader(), partes: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < max) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value); total += value.length;
    }
  } finally { leitor.cancel().catch(() => {}); }
  const tudo = new Uint8Array(Math.min(total, max));
  let p = 0;
  for (const v of partes) { const fatia = v.subarray(0, tudo.length - p); tudo.set(fatia, p); p += fatia.length; if (p >= tudo.length) break; }
  return new TextDecoder().decode(tudo);
}

const AUSENTE = Symbol("ausente");
function caminhoJson(dado: unknown, caminho: string): unknown {
  let no: unknown = dado;
  for (const parte of caminho.replace(/\[(-?\d+)\]/g, ".$1").split(".").filter(Boolean)) {
    if (Array.isArray(no) && /^-?\d+$/.test(parte)) {
      const i = Number(parte), k = i < 0 ? no.length + i : i;
      if (k < 0 || k >= no.length) return AUSENTE;
      no = no[k];
    } else if (no && typeof no === "object" && parte in (no as object)) {
      no = (no as Record<string, unknown>)[parte];
    } else return AUSENTE;
  }
  return no;
}
function jsonOuNada(t: string): unknown {
  try { return t && t.trim() ? JSON.parse(t) : AUSENTE; } catch { return AUSENTE; }
}

function mascararTelefone(v: string): string {
  if (v.includes("*") || v.includes("•")) return v;
  let resto = (v.match(/\d/g) || []).length - 2;
  return v.replace(/\d/g, (d) => (resto-- > 0 ? "*" : d));
}
function mascararEmail(v: string): string {
  if (v.includes("*")) return v;
  const [l, d] = v.split("@");
  return d ? `${l[0] || ""}***@${d}` : "***";
}

// ── Detecção (probe_detector do MailAccess) ──────────────────
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === "string" && v ? [v] : []);

function condicaoJson(dado: unknown, c: Def): boolean {
  const v = caminhoJson(dado, String(c.path || ""));
  if ("equals" in c) return v !== AUSENTE && JSON.stringify(v) === JSON.stringify(c.equals);
  if ("contains" in c) return v !== AUSENTE && String(v).includes(String(c.contains));
  if ("nonEmpty" in c) {
    const cheio = v !== AUSENTE && v !== null && v !== "" && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && v && !Object.keys(v).length);
    return cheio === Boolean(c.nonEmpty);
  }
  if ("exists" in c) return (v !== AUSENTE && v !== null) === Boolean(c.exists);
  return v !== AUSENTE && v !== null;
}
const condicoes = (v: unknown): Def[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : v && typeof v === "object" ? [v as Def] : []);

const DESAFIO_WAF = /just a moment\.\.\.|cf-chl-|attention required! \| cloudflare|captcha-delivery|px-captcha|_incapsula_resource|access denied.{0,40}akamai/i;

export function detectar(d: Def, corpoBruto: string, status: number, urlFinal: string): "hit" | "miss" | "inconclusive" {
  const corpo = desescapar(corpoBruto);
  if ("e_code" in d && "m_code" in d) {
    const e = String(d.e_string ?? ""), m = String(d.m_string ?? "");
    const ePres = status === d.e_code && (!e || corpo.includes(e));
    const mPres = status === d.m_code && (!m || corpo.includes(m));
    if (ePres && mPres && e && m.includes(e) && e !== m) return "miss";
    if (ePres) return "hit";
    if (mPres) return "miss";
    return "inconclusive";
  }
  if (status === 429 || (status >= 500 && status <= 599)) return "inconclusive";
  if (corpo && DESAFIO_WAF.test(corpo.slice(0, 20000))) return "inconclusive";
  const tipo = String(d.checkType || "status_code");
  if (tipo !== "json" && Array.isArray(d.missingStatus) && d.missingStatus.includes(status)) return "miss";
  if ((tipo === "message" || tipo === "tags") && (status === 404 || status === 410)) return "miss";
  if (tipo === "json") {
    const dado = jsonOuNada(corpoBruto);
    if (dado !== AUSENTE) {
      const achou = condicoes(d.jsonFound);
      if (achou.length && achou.every((c) => condicaoJson(dado, c)) && (!d.foundStatus || d.foundStatus.includes(status))) return "hit";
      if (condicoes(d.jsonMissing).some((c) => condicaoJson(dado, c))) return "miss";
    }
    if (Array.isArray(d.missingStatus) && d.missingStatus.includes(status)) return "miss";
    return "inconclusive";
  }
  if (tipo === "message" || tipo === "tags") {
    if (!corpo.trim()) return "inconclusive";
    const pres = lista(d.presenseStrs), aus = lista(d.absenceStrs);
    if (d.messageStrict) {
      if (pres.length && pres.every((x) => corpo.includes(x))) return "hit";
      if (aus.some((x) => corpo.includes(x))) return "miss";
      return "inconclusive";
    }
    if (aus.some((x) => corpo.includes(x))) return "miss";
    if (pres.length) return pres.every((x) => corpo.includes(x)) ? "hit" : "miss";
    return aus.length ? "hit" : "miss";
  }
  if (tipo === "status_code") {
    if (status === 200) {
      if (lista(d.absenceStrs).some((x) => corpo.includes(x))) return "miss";
      return corpo.length < Number(d.min_response_bytes ?? 500) ? "inconclusive" : "hit";
    }
    return status === 404 ? "miss" : status === 403 && d.ignore403 ? "inconclusive" : "miss";
  }
  if (tipo === "response_url") {
    if (d.errorUrl && urlFinal.includes(String(d.errorUrl))) return "miss";
    if (status === 404 || status === 410) return "miss";
    if (status === 429 || status === 503) return "inconclusive";
    return "hit";
  }
  return "miss";
}

/** Página que responde 200 para qualquer entrada (domínio puro ou busca) não prova conta. */
function urlNaoDiscrimina(url: string, token: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  const caminho = u.pathname.replace(/^\/+|\/+$/g, "").toLowerCase(), tok = token.toLowerCase();
  if (tok && caminho.includes(tok)) return false;
  if (!caminho) return true;
  const ultimo = caminho.split("/").pop() || "";
  if (tok && ultimo && ultimo.length < tok.length && tok.startsWith(ultimo) && "._-".includes(tok[ultimo.length])) return true;
  if (/search|find|lookup|results/.test(caminho)) return true;
  return [...u.searchParams.keys()].some((k) => ["q", "query", "search", "keyword", "term", "s"].includes(k.toLowerCase()));
}

// ── Requisições ──────────────────────────────────────────────
function substituir(v: unknown, mapa: Record<string, string>): unknown {
  if (typeof v === "string") { let s = v; for (const [k, x] of Object.entries(mapa)) s = s.split(k).join(x); return s; }
  if (Array.isArray(v)) return v.map((x) => substituir(x, mapa));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, substituir(x, mapa)]));
  return v;
}

function cookiesDe(r: Response): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of r.headers.getSetCookie?.() ?? []) {
    const par = c.split(";")[0], i = par.indexOf("=");
    if (i > 0) out[par.slice(0, i).trim()] = par.slice(i + 1).trim();
  }
  return out;
}

function seletor(corpo: string, sel: unknown): string | null {
  if (typeof sel !== "string") return null;
  const m = sel.match(/^\s*(meta|input)\s*\[\s*name\s*=\s*['"]([^'"]+)['"]\s*\]\s*$/i);
  const tag = (m?.[1] || (sel.toLowerCase().includes("meta") ? "meta" : "input")).toLowerCase();
  const nome = (m?.[2] || "csrf-token").toLowerCase(), attr = tag === "meta" ? "content" : "value";
  for (const t of corpo.matchAll(new RegExp(`<${tag}\\b[^>]*>`, "gi"))) {
    const at: Record<string, string> = {};
    for (const a of t[0].matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) at[a[1].toLowerCase()] = a[3] ?? a[4] ?? a[5] ?? "";
    if ((at.name || "").toLowerCase() === nome) return desescapar(at[attr] || "") || null;
  }
  return null;
}

/** Converte regex do Python para JavaScript (grupos nomeados e flags embutidas). */
export function regexPy(p: string): RegExp | null {
  try {
    let flags = "";
    const s = p.replace(/^\(\?([aiLmsux]+)\)/, (_, f: string) => { if (f.includes("i")) flags += "i"; if (f.includes("s")) flags += "s"; if (f.includes("m")) flags += "m"; return ""; })
      .replace(/\(\?P<(\w+)>/g, "(?<$1>").replace(/\(\?P=(\w+)\)/g, "\\k<$1>");
    return new RegExp(s, flags);
  } catch { return null; }
}

async function preCheck(d: Def): Promise<{ cookies: Record<string, string>; csrf: string | null; tokens: Record<string, string> }> {
  const c = d.pre_check;
  if (!c || typeof c !== "object" || !(c.url || c.endpoint)) return { cookies: {}, csrf: null, tokens: {} };
  const r = await fetch(c.url || c.endpoint, {
    method: String(c.method || "GET").toUpperCase(),
    headers: { "User-Agent": agente(), ...(c.headers || {}) },
    body: c.body || c.data || undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const cookies = cookiesDe(r), corpo = await lerCorpo(r);
  let csrf = seletor(corpo, c.extract_csrf);
  if (!csrf && typeof c.cookie_name === "string") csrf = cookies[c.cookie_name] ?? null;
  csrf ||= cookies.csrftoken ?? null;
  const tokens: Record<string, string> = {};
  for (const [nome, padrao] of Object.entries(c.extract_regex || {})) {
    const m = regexPy(String(padrao))?.exec(corpo);
    if (m) tokens[nome] = m[1] ?? m[0];
  }
  return { cookies, csrf, tokens };
}

function extrair(d: Def, corpo: string): Record<string, string> | undefined {
  const spec = d.extract_fields;
  if (!spec || typeof spec !== "object") return;
  const out: Record<string, string> = {};
  let dado: unknown;
  for (const [campo, regra] of Object.entries(spec as Record<string, Def>)) {
    let bruto: unknown = null;
    if ((regra.source || "json") === "json") {
      dado ??= jsonOuNada(corpo);
      const v = caminhoJson(dado, String(regra.path || ""));
      bruto = v === AUSENTE ? null : v;
    } else if (regra.source === "regex") {
      const m = regexPy(String(regra.pattern || ""))?.exec(corpo);
      if (m) bruto = m[Number(regra.group ?? 1)] ?? m[0];
    }
    if (bruto === null || bruto === undefined || bruto === "") continue;
    let v = Array.isArray(bruto) ? bruto.filter((x) => x !== null && x !== "").join(regra.join || ", ") : typeof bruto === "object" ? "" : String(bruto).trim();
    if (!v) continue;
    if (regra.mask === "phone") v = mascararTelefone(v);
    else if (regra.mask === "email") v = mascararEmail(v);
    out[campo] = v.slice(0, 300);
  }
  return Object.keys(out).length ? out : undefined;
}

function emailControle(email: string): string {
  const aleatorio = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
  return `pc${aleatorio}@${email.split("@")[1]}`;
}

/** Verifica o site e, se der "encontrado", repete com um e-mail inventado do mesmo
    domínio: se também der "encontrado", o site responde igual para qualquer um. */
async function verificarComControle(d: Def, email: string): Promise<ResultadoSite> {
  const r = await verificarSite(d, email);
  if (r.veredito !== "encontrado") return r;
  const c = await verificarSite(d, emailControle(email));
  if (c.veredito === "encontrado") return { ...r, veredito: "inconclusivo", detalhes: undefined, controle: true };
  return r;
}

async function verificarSite(d: Def, email: string): Promise<ResultadoSite> {
  const base: ResultadoSite = { id: d.id, dominio: d.domain || "", categoria: d.category || "other", fluxo: d.flow || "other", veredito: "erro" };
  try {
    const pc = await preCheck(d);
    const mapa: Record<string, string> = {
      "{md5}": md5(email.trim().toLowerCase()), "{email}": email, "{username}": email,
      "{csrftoken_value}": pc.csrf || "", "{csrf_token}": pc.csrf || "",
    };
    for (const [k, v] of Object.entries(pc.cookies)) mapa[`{${k}_value}`] = v;
    for (const [k, v] of Object.entries(pc.tokens)) mapa[`{${k}}`] = v;
    const url = String(substituir(d.uri_check, mapa));
    const cab: Record<string, string> = substituir(d.headers || {}, mapa) as Record<string, string>;
    if (!Object.keys(cab).some((k) => k.toLowerCase() === "user-agent")) cab["User-Agent"] = agente();
    const cookieTxt = Object.entries(pc.cookies).map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookieTxt && !Object.keys(cab).some((k) => k.toLowerCase() === "cookie")) cab.Cookie = cookieTxt;
    const tipoConteudo = Object.entries(cab).find(([k]) => k.toLowerCase() === "content-type")?.[1]?.toLowerCase() || "";
    const carga = substituir(d.requestPayload, mapa);
    const comoForm = String(d.body_type || "").toLowerCase() === "form" || tipoConteudo.includes("form-urlencoded");
    let corpoReq: string | undefined;
    if (carga !== undefined && carga !== null) {
      if (typeof carga === "object" && !comoForm) {
        corpoReq = JSON.stringify(carga);
        if (!tipoConteudo) cab["Content-Type"] = "application/json";
      } else if (typeof carga === "object") {
        corpoReq = new URLSearchParams(Object.entries(carga as Record<string, unknown>).map(([k, v]) => [k, String(v)])).toString();
        if (!tipoConteudo) cab["Content-Type"] = "application/x-www-form-urlencoded";
      } else corpoReq = String(carga);
    }
    const r = await fetch(url, {
      method: String(d.requestMethod || "GET").toUpperCase(),
      headers: cab,
      body: corpoReq,
      redirect: d.follow_redirects === false ? "manual" : "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const corpo = await lerCorpo(r);
    base.status = r.status;
    const baixo = desescapar(corpo).toLowerCase();
    if (lista(d.rate_limited_strings).some((x) => baixo.includes(x.toLowerCase())) || [429, 503, 599].includes(r.status)) {
      return { ...base, veredito: "limitado" };
    }
    let v = detectar(d, corpo, r.status, r.url || url);
    if (v === "hit" && urlNaoDiscrimina(r.url || url, email.split("@")[0])) v = "inconclusive";
    if (v === "hit") return { ...base, veredito: "encontrado", detalhes: extrair(d, corpo) };
    return { ...base, veredito: v === "miss" ? "nao" : "inconclusivo" };
  } catch {
    return base;
  }
}

// ── Módulos complementares ───────────────────────────────────
async function obterJson(url: string, init: RequestInit = {}): Promise<{ status: number; dado: unknown }> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(12000), headers: { "User-Agent": agente(), Accept: "application/json", ...(init.headers || {}) } });
  const t = await lerCorpo(r);
  const dado = jsonOuNada(t);
  return { status: r.status, dado: dado === AUSENTE ? null : dado };
}

// deno-lint-ignore no-explicit-any
type J = any;

async function gravatar(email: string): Promise<Achado | null> {
  const h = md5(email.trim().toLowerCase());
  const { status, dado } = await obterJson(`https://en.gravatar.com/${h}.json`);
  if (status !== 200) return null;
  const e: J = (dado as J)?.entry?.[0];
  if (!e) return null;
  const itens: [string, string][] = [];
  if (e.displayName) itens.push(["Nome exibido", e.displayName]);
  if (e.name?.formatted) itens.push(["Nome", e.name.formatted]);
  if (e.preferredUsername) itens.push(["Usuário", e.preferredUsername]);
  if (e.currentLocation) itens.push(["Localização informada", e.currentLocation]);
  if (e.aboutMe) itens.push(["Sobre", String(e.aboutMe).slice(0, 300)]);
  if (e.thumbnailUrl) itens.push(["Foto", `${e.thumbnailUrl}?s=400`]);
  const contas = (e.accounts || []).map((a: J) => `${a.shortname || a.domain}: ${a.url}${a.verified === "true" || a.verified === true ? " (verificada)" : ""}`);
  for (const u of e.urls || []) contas.push(`${u.title || "Site"}: ${u.value}`);
  return { modulo: "gravatar", titulo: "Perfil Gravatar", grau: "confirmado", url: e.profileUrl || `https://gravatar.com/${h}`, itens, lista: contas.length ? contas : undefined };
}

async function github(email: string): Promise<Achado | null> {
  const { status, dado } = await obterJson(`https://api.github.com/search/users?q=${encodeURIComponent(email)}%20in:email`, { headers: { Accept: "application/vnd.github+json" } });
  if (status !== 200) throw new Error(`GitHub HTTP ${status}`);
  const u: J = (dado as J)?.items?.[0];
  if (!u) return null;
  const det = await obterJson(`https://api.github.com/users/${encodeURIComponent(u.login)}`, { headers: { Accept: "application/vnd.github+json" } }).catch(() => null);
  const p: J = det?.status === 200 ? det.dado : {};
  const itens: [string, string][] = [["Usuário", u.login]];
  if (p.name) itens.push(["Nome", p.name]);
  if (p.company) itens.push(["Empresa", p.company]);
  if (p.location) itens.push(["Localização informada", p.location]);
  if (p.blog) itens.push(["Site", p.blog]);
  if (p.bio) itens.push(["Bio", String(p.bio).slice(0, 300)]);
  if (p.created_at) itens.push(["Conta criada em", new Date(p.created_at).toLocaleDateString("pt-BR")]);
  if (u.avatar_url) itens.push(["Foto", u.avatar_url]);
  return { modulo: "github", titulo: "GitHub (e-mail público no perfil)", grau: "confirmado", url: u.html_url, itens };
}

async function vazamentos(email: string): Promise<Achado | null> {
  const { status, dado } = await obterJson(`https://api.xposedornot.com/v1/check-email/${encodeURIComponent(email)}`);
  if (status === 404) return null;
  if (status !== 200) throw new Error(`XposedOrNot HTTP ${status}`);
  const nomes: string[] = ((dado as J)?.breaches || []).flat().map(String).filter(Boolean);
  if (!nomes.length) return null;
  return {
    modulo: "xposedornot", titulo: "Vazamentos de dados públicos", grau: "alerta", url: "https://xposedornot.com",
    itens: [["Vazamentos com este e-mail", String(nomes.length)]], lista: nomes,
  };
}

async function infostealer(email: string): Promise<Achado | null> {
  const { status, dado } = await obterJson(`https://cavalier.hudsonrock.com/api/json/v2/osint-tools/search-by-email?email=${encodeURIComponent(email)}`);
  if (status !== 200) throw new Error(`Hudson Rock HTTP ${status}`);
  const st: J[] = (dado as J)?.stealers || [];
  if (!st.length) return null;
  const lista = st.slice(0, 10).map((s) => {
    const partes = [
      s.date_compromised ? `comprometido em ${new Date(s.date_compromised).toLocaleDateString("pt-BR")}` : "",
      s.operating_system ? `sistema ${s.operating_system}` : "",
      s.computer_name ? `computador ${s.computer_name}` : "",
      s.ip ? `IP ${s.ip}` : "",
      Array.isArray(s.antiviruses) && s.antiviruses.length ? `antivírus ${s.antiviruses.join(", ")}` : "",
      Array.isArray(s.top_logins) && s.top_logins.length ? `logins ${s.top_logins.slice(0, 5).join(", ")}` : "",
    ].filter(Boolean);
    return partes.join(" · ");
  });
  return {
    modulo: "hudsonrock", titulo: "Computador infectado por infostealer", grau: "alerta", url: "https://www.hudsonrock.com/free-tools",
    itens: [["Infecções registradas", String(st.length)]], lista,
  };
}

async function pgp(email: string): Promise<Achado | null> {
  const r = await fetch(`https://keys.openpgp.org/vks/v1/by-email/${encodeURIComponent(email)}`, { signal: AbortSignal.timeout(10000) });
  await r.body?.cancel();
  if (r.status !== 200) return null;
  return {
    modulo: "pgp", titulo: "Chave PGP publicada", grau: "confirmado", url: `https://keys.openpgp.org/search?q=${encodeURIComponent(email)}`,
    itens: [["Servidor", "keys.openpgp.org (endereço confirmado pelo titular)"]],
  };
}

function provedorPorMx(hosts: string[], dominio: string): string {
  const tem = (...x: string[]) => hosts.some((h) => x.some((n) => h.includes(n)));
  if (!hosts.length) return "sem servidor de e-mail (MX)";
  if (tem("aspmx.l.google.com", "googlemail.com", "google.com")) return "Google (Gmail / Workspace)";
  if (tem(".mail.protection.outlook.com", ".outlook.com", "hotmail.com")) return "Microsoft (Outlook / 365)";
  if (tem("yahoodns.net", "mail.yahoo.com")) return "Yahoo";
  if (tem("icloud.com", "me.com")) return "Apple iCloud";
  if (tem("protonmail.ch", "protonmail.com", "proton.me")) return "Proton Mail";
  if (tem("zoho.com", "zoho.eu", "zohomail.com")) return "Zoho";
  if (tem("uol.com.br")) return "UOL";
  if (tem("terra.com.br")) return "Terra";
  if (tem("locaweb.com.br")) return "Locaweb";
  if (tem("hostinger.com")) return "Hostinger (hospedagem compartilhada)";
  if (tem("secureserver.net")) return "GoDaddy";
  if (tem("messagingengine.com", "fastmail.com")) return "Fastmail";
  if (hosts.some((h) => h === dominio || h.endsWith("." + dominio))) return "servidor próprio do domínio";
  return "outro provedor";
}

async function analisarDominio(email: string): Promise<Dominio> {
  const dominio = email.split("@")[1].toLowerCase();
  const { dado } = await obterJson(`https://dns.google/resolve?name=${encodeURIComponent(dominio)}&type=MX`);
  const mx = ((dado as J)?.Answer || []).filter((a: J) => a.type === 15)
    .map((a: J) => String(a.data).split(" "))
    .sort((a: string[], b: string[]) => Number(a[0]) - Number(b[0]))
    .map((p: string[]) => (p[1] || "").replace(/\.$/, "").toLowerCase()).filter(Boolean);
  return { dominio, mx, provedor: provedorPorMx(mx, dominio), descartavel: DESCARTAVEIS.has(dominio) };
}

// ── Execução ─────────────────────────────────────────────────
export async function verificarContas(emailBruto: string, aoEvento: (e: Evento) => void = () => {}, prazoMs = 80000): Promise<ResultadoContas> {
  const email = emailBruto.trim();
  if (!EMAIL_RE.test(email)) throw new Error("E-mail inválido.");
  const inicio = new Date(), limite = Date.now() + prazoMs;
  const res: ResultadoContas = { email, inicio: inicio.toISOString(), fim: "", dominio: null, sites: [], achados: [], falhas: [] };
  aoEvento({ tipo: "inicio", email, total: SITES.length });

  const modulos: [string, (e: string) => Promise<Achado | null>][] = [
    ["Gravatar", gravatar], ["GitHub", github], ["XposedOrNot", vazamentos], ["Hudson Rock", infostealer], ["keys.openpgp.org", pgp],
  ];
  const extras = Promise.all([
    analisarDominio(email).then((d) => { res.dominio = d; aoEvento({ tipo: "dominio", dominio: d }); }).catch(() => res.falhas.push("DNS (MX)")),
    ...modulos.map(([nome, f]) => f(email)
      .then((a) => { if (a) { res.achados.push(a); aoEvento({ tipo: "achado", achado: a }); } })
      .catch(() => res.falhas.push(nome))),
  ]);

  const fila = [...SITES].sort(() => Math.random() - 0.5);
  let feitos = 0;
  const trabalhador = async () => {
    for (let d = fila.shift(); d; d = fila.shift()) {
      const s = Date.now() > limite
        ? { id: d.id, dominio: d.domain || "", categoria: d.category || "other", fluxo: d.flow || "other", veredito: "nao_verificado" as const }
        : await verificarComControle(d, email);
      res.sites.push(s);
      aoEvento({ tipo: "site", site: s, feitos: ++feitos, total: SITES.length });
    }
  };
  await Promise.all([...Array.from({ length: CONCORRENCIA }, trabalhador), extras]);
  res.sites.sort((a, b) => a.dominio.localeCompare(b.dominio));
  res.fim = new Date().toISOString();
  return res;
}

export const CATEGORIAS: Record<string, string> = {
  forum: "Fórum", social_media: "Rede social", shopping: "Compras", dev: "Programação", programing: "Programação", learning: "Educação",
  crm: "Negócios / CRM", entertainment: "Entretenimento", music: "Música", sport: "Esporte", other: "Outros", software: "Software",
  news: "Notícias", adult: "Conteúdo adulto", porn: "Conteúdo adulto", creator: "Criadores de conteúdo", health: "Saúde", medical: "Saúde",
  medias: "Mídia", cms: "Sites e blogs", dating: "Relacionamento", fitness: "Esporte", jobs: "Empregos", mails: "E-mail", community: "Comunidade",
  gaming: "Jogos", travel: "Viagem", products: "Produtos", hosting: "Hospedagem", productivity: "Produtividade", crowfunding: "Financiamento coletivo",
  osint: "OSINT", real_estate: "Imóveis", company: "Empresa",
};
export const FLUXOS: Record<string, string> = { register: "tela de cadastro", login: "tela de entrada", other: "consulta pública" };
export const CAMPOS: Record<string, string> = {
  name: "Nome", display_name: "Nome exibido", username: "Usuário", phone_hint: "Telefone (parcial)", email_recovery: "E-mail de recuperação",
  avatar: "Foto", streak: "Sequência", user_id: "ID do usuário", entity_type: "Tipo de conta", account_locked: "Conta bloqueada",
  server_location: "Servidor", is_passwordless: "Sem senha", has_mandatory_sso: "Login corporativo obrigatório",
};
export const categoria = (c: string) => CATEGORIAS[c] || "Outros";
export const valorCampo = (v: string) => (v === "true" ? "sim" : v === "false" ? "não" : v);
export const detalhesTexto = (d?: Record<string, string>, sep = "; ") =>
  d ? Object.entries(d).filter(([k]) => k !== "avatar").map(([k, v]) => `${CAMPOS[k] || k}: ${valorCampo(v)}`).join(sep) : "";
