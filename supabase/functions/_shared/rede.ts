// Consulta de IP, domínio e e-mail em registros públicos (RDAP, ipinfo.io, DNS do Google),
// com registro de cada fonte (endereço, horário e SHA-256 da resposta) para o relatório.
// Mesma lógica da ferramenta "Provedor por IP, domínio ou e-mail" do app.

export interface Fonte { rotulo: string; url: string; final: string; quando: Date; hash: string; bruto: string }
export interface ResultadoRede {
  tipo: "ip" | "dominio" | "email";
  alvo: string;
  dominio?: string;
  titulo: string;
  subtitulo: string;
  pares: [string, string][];
  avisos: string[];
  fontes: Fonte[];
  conferir: { rotulo: string; url: string }[];
  consultadoEm: Date;
}

const ipv4Re = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const ehIPv6 = (s: string) => /^[0-9a-f:]+$/i.test(s) && s.includes(":") && s.split(":").length >= 3;

export function normalizarAlvo(v: string): { tipo: "ip" | "dominio" | "email"; valor: string; dominio?: string; porta?: string } | null {
  let s = String(v || "").trim();
  if (!s) return null;
  if (s.includes("@") && !s.includes("/")) {
    const valor = s.replace(/^mailto:/i, "");
    const dom = valor.split("@").pop()!.toLowerCase().replace(/[>\s]/g, "");
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dom)) return null;
    return { tipo: "email", valor, dominio: dom };
  }
  const semPorta = s.replace(/^\[([^\]]+)\](:\d+)?$/, "$1");
  if (ipv4Re.test(semPorta.replace(/:\d+$/, ""))) {
    const [ip, porta] = semPorta.split(":");
    return { tipo: "ip", valor: ip, porta };
  }
  if (ehIPv6(semPorta)) return { tipo: "ip", valor: semPorta.toLowerCase() };
  s = s.replace(/^[a-z]+:\/\//i, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "").toLowerCase().replace(/^www\./, "");
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(s)) return { tipo: "dominio", valor: s };
  return null;
}

function ipEspecial(ip: string): string | null {
  if (ehIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === "::1" || l.startsWith("fe80") || l.startsWith("fc") || l.startsWith("fd")) return "endereço IPv6 interno (rede local); não identifica ninguém na internet";
    return null;
  }
  const [a, b] = ip.split(".").map(Number);
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return "endereço de rede interna (privado); não identifica ninguém na internet. Peça o IP público ao provedor da aplicação";
  if (a === 100 && b >= 64 && b <= 127) return "faixa de CGNAT (100.64.0.0/10): endereço interno da operadora, não é o IP público. Peça à aplicação o IP público e a porta lógica";
  if (a === 127) return "endereço local (loopback); não identifica ninguém";
  return null;
}

// deno-lint-ignore no-explicit-any
type J = any;
interface Entidade { papeis: string[]; nome: string; email: string; docs: string[] }
function entidades(obj: J, out: Entidade[] = []): Entidade[] {
  for (const e of obj?.entities || []) {
    const v = (e.vcardArray && e.vcardArray[1]) || [];
    const get = (k: string) => (v.find((x: J) => x[0] === k) || [])[3] || "";
    out.push({
      papeis: e.roles || [], nome: get("fn"), email: get("email"),
      docs: (e.publicIds || []).map((p: J) => `${(p.type || "").toUpperCase()} ${p.identifier}`),
    });
    entidades(e, out);
  }
  return out;
}
function evento(obj: J, acao: string): Date | null {
  const ev = (obj?.events || []).find((x: J) => x.eventAction === acao);
  return ev ? new Date(ev.eventDate) : null;
}

export async function sha256Hex(dados: string | Uint8Array): Promise<string> {
  const bytes = typeof dados === "string" ? new TextEncoder().encode(dados) : dados;
  const buf = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function dataHoraBrasilia(d: Date): string {
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
export function dataHoraUtc(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`;
}

const PROVEDORES_EMAIL: [RegExp, string][] = [
  [/google|gmail/, "Google (Gmail / Google Workspace)"], [/outlook|hotmail|microsoft|live\.com/, "Microsoft (Outlook / Microsoft 365)"],
  [/yahoo/, "Yahoo"], [/icloud|apple|me\.com/, "Apple (iCloud)"], [/uol|bol/, "UOL / BOL"], [/terra/, "Terra"],
  [/protonmail|proton\.ch/, "Proton Mail (Suíça)"], [/zoho/, "Zoho"], [/locaweb/, "Locaweb"], [/hostgator/, "HostGator"], [/titan/, "Titan Email"],
];

export class ErroConsulta extends Error {}

export async function consultarRede(entrada: string): Promise<ResultadoRede> {
  const t = normalizarAlvo(entrada);
  if (!t) throw new ErroConsulta("Não reconheci um IP, domínio ou e-mail válido.");
  const fontes: Fonte[] = [];
  const obter = async (url: string, rotulo: string): Promise<J> => {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { Accept: "application/rdap+json, application/json", "User-Agent": "PlantaoCheck/1.0" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const txt = await r.text();
    fontes.push({ rotulo, url, final: r.url || url, quando: new Date(), hash: await sha256Hex(txt), bruto: txt });
    return JSON.parse(txt);
  };
  const base = { fontes, consultadoEm: new Date(), avisos: [] as string[] };

  if (t.tipo === "ip") {
    const ip = t.valor;
    const especial = ipEspecial(ip);
    if (especial) throw new ErroConsulta(`${ip}: ${especial}.`);
    const [rdap, info] = await Promise.allSettled([
      obter("https://rdap.org/ip/" + ip, "RDAP — registro do bloco de endereços IP"),
      obter(`https://ipinfo.io/${ip}/json`, "ipinfo.io — rede, nome reverso e localização aproximada"),
    ]);
    if (rdap.status !== "fulfilled") throw new ErroConsulta(`O registro do IP não respondeu (${(rdap.reason as Error)?.message ?? "erro"}). Tente em instantes.`);
    const r = rdap.value, inf = info.status === "fulfilled" ? info.value : {};
    const ents = entidades(r);
    const tit = ents.find((x) => x.papeis.includes("registrant")) || ents.find((x) => x.papeis.includes("administrative"));
    const abuso = ents.find((x) => x.papeis.includes("abuse") && x.email) || ents.find((x) => x.email);
    const asn = (inf.org || "").match(/^AS(\d+)/)?.[1] || r.nicbr_autnum || "";
    const titNome = tit?.nome || (inf.org || "").replace(/^AS\d+\s*/, "") || r.name || "Não identificado";
    const registro = evento(r, "registration");
    const fonteIp = fontes.find((f) => f.rotulo.startsWith("RDAP"));
    const v6 = ehIPv6(ip);
    if (!v6) base.avisos.push("Porta lógica: operadoras compartilham o mesmo IPv4 entre vários clientes (CGNAT). Sem a porta lógica de origem, o provedor pode não identificar o assinante.");
    return {
      ...base, tipo: "ip", alvo: ip, titulo: titNome, subtitulo: "Titular do bloco de endereços IP",
      pares: ([
        ["IP", `${ip} (${v6 ? "IPv6" : "IPv4"})`],
        ["CNPJ / documento", (tit?.docs || []).join(", ")],
        ["Sistema autônomo (ASN)", asn ? `AS${asn}` : ""],
        ["Bloco", r.handle || `${r.startAddress} – ${r.endAddress}`],
        ["País", r.country || inf.country || ""],
        ["Contato de abuso", abuso?.email || ""],
        ["Nome reverso", inf.hostname || ""],
        ["Localização aproximada", [inf.city, inf.region].filter(Boolean).join(", ") ? `${[inf.city, inf.region].filter(Boolean).join(", ")} (estimativa comercial; não serve como endereço do usuário)` : ""],
        ["Registro", registro ? dataHoraBrasilia(registro) : ""],
      ] as [string, string][]).filter(([, v]) => v),
      conferir: [
        ...((r.country === "BR" || /registro\.br/.test(fonteIp?.final || "")) ? [{ rotulo: "WHOIS do Registro.br", url: "https://registro.br/tecnologia/ferramentas/whois/?search=" + encodeURIComponent(ip) }] : []),
        { rotulo: "Registro RDAP consultado", url: fonteIp?.final || "https://rdap.org/ip/" + ip },
      ],
    };
  }

  const dom = t.tipo === "email" ? t.dominio! : t.valor;
  const ehBr = dom.endsWith(".br");
  const [rdap, dnsA, dnsMx] = await Promise.allSettled([
    obter((ehBr ? "https://rdap.registro.br/domain/" : "https://rdap.org/domain/") + dom, "RDAP — registro do domínio"),
    obter(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=A`, "DNS (Google) — endereço IP do site"),
    t.tipo === "email" ? obter(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=MX`, "DNS (Google) — servidor de e-mail") : Promise.resolve(null),
  ]);
  const r = rdap.status === "fulfilled" ? rdap.value : null;
  const ents = r ? entidades(r) : [];
  const tit = ents.find((x) => x.papeis.includes("registrant"));
  const registrar = ents.find((x) => x.papeis.includes("registrar"));
  const ips: string[] = dnsA.status === "fulfilled" ? (dnsA.value?.Answer || []).filter((a: J) => a.type === 1).map((a: J) => a.data) : [];
  const mx: string[] = dnsMx.status === "fulfilled" && dnsMx.value ? (dnsMx.value.Answer || []).filter((a: J) => a.type === 15).map((a: J) => a.data.split(" ").pop().replace(/\.$/, "")) : [];
  let hosp: { nome: string; doc: string; abuso: string } | null = null;
  if (ips[0]) {
    try {
      const ri = await obter("https://rdap.org/ip/" + ips[0], "RDAP — bloco IP da hospedagem");
      const ei = entidades(ri);
      const ti = ei.find((x) => x.papeis.includes("registrant"));
      hosp = { nome: ti?.nome || ri.name || "", doc: (ti?.docs || []).join(", "), abuso: ei.find((x) => x.papeis.includes("abuse") && x.email)?.email || "" };
    } catch { /* sem hospedagem */ }
  }
  if (!r && !ips.length && !mx.length) throw new ErroConsulta(`Não encontrei registro para ${dom}. O domínio pode não existir.`);
  const provEmail = mx.length ? PROVEDORES_EMAIL.find(([re]) => mx.some((m) => re.test(m)))?.[1] : undefined;
  const criado = evento(r, "registration"), expira = evento(r, "expiration"), alterado = evento(r, "last changed");
  const recente = criado && Date.now() - criado.getTime() < 90 * 86_400_000;
  if (!r) base.avisos.push(`O registro do domínio não respondeu.${ehBr ? "" : " Alguns domínios estrangeiros não têm registro público consultável."}`);
  if (recente) base.avisos.push("Domínio criado há menos de 90 dias: padrão comum em sites de golpe.");
  if (/cloudflare/i.test(hosp?.nome || "")) base.avisos.push("O site está atrás da Cloudflare, que esconde a hospedagem real; a Cloudflare informa a origem mediante requisição ou ordem.");
  const fonteDom = fontes.find((f) => f.rotulo === "RDAP — registro do domínio");
  return {
    ...base, tipo: t.tipo, alvo: t.valor, dominio: dom, titulo: dom,
    subtitulo: t.tipo === "email" ? `Domínio do e-mail ${t.valor}` : "Domínio",
    pares: ([
      ["Titular", tit?.nome || (r ? "oculto pelo registro (privacidade)" : "")],
      ["CPF / CNPJ", (tit?.docs || []).join(", ")],
      ["Registrador", registrar?.nome || (ehBr && r ? "Registro.br (NIC.br)" : "")],
      ["Criado em", criado ? dataHoraBrasilia(criado) + (recente ? " (recente)" : "") : ""],
      ["Última alteração", alterado ? dataHoraBrasilia(alterado) : ""],
      ["Expira em", expira ? dataHoraBrasilia(expira) : ""],
      ["Servidores DNS", (r?.nameservers || []).map((n: J) => n.ldhName).join(", ")],
      ["IP do site", ips.join(", ")],
      ["Hospedagem", hosp ? `${hosp.nome}${hosp.doc ? ` (${hosp.doc})` : ""}${hosp.abuso ? ` — ${hosp.abuso}` : ""}` : ""],
      ["Servidor de e-mail", mx.length ? `${mx.join(", ")}${provEmail ? ` — ${provEmail}` : ""}` : ""],
    ] as [string, string][]).filter(([, v]) => v),
    conferir: [
      ehBr ? { rotulo: "WHOIS do Registro.br", url: "https://registro.br/tecnologia/ferramentas/whois/?search=" + encodeURIComponent(dom) }
        : { rotulo: "Consulta da ICANN", url: "https://lookup.icann.org/pt/lookup?name=" + encodeURIComponent(dom) },
      ...(fonteDom ? [{ rotulo: "Registro RDAP consultado", url: fonteDom.final }] : []),
    ],
  };
}
