// Análise de site suspeito (inspirada nos módulos do web-check, de Alicia Sykes, MIT):
// redirecionamentos, cabeçalhos, tecnologia, dados de contato e identificadores
// de rastreamento na página (pivôs entre sites do mesmo golpista), registro do
// domínio (RDAP), certificados (crt.sh), DNS e primeira captura no Arquivo da Web.
import { agente, lerCorpo } from "./contas.ts";

export type EventoSite = { tipo: "etapa"; etapa: string; ok: boolean };
export interface Salto { url: string; status: number; local?: string }
export interface ResultadoSite {
  dominio: string;
  inicio: string;
  fim: string;
  saltos: Salto[];
  final?: { url: string; status: number; titulo: string; descricao: string; cabecalhos: [string, string][]; cookies: string[] };
  tecnologias: string[];
  pagina: { emails: string[]; telefones: string[]; whatsapp: string[]; cnpjs: string[]; pix: string[]; redes: string[]; rastreadores: [string, string][]; cripto: string[] };
  registro?: { criado?: string; expira?: string; alterado?: string; registrador?: string; titular?: string; documento?: string; servidores: string[] };
  certificados?: { total: number; primeiro?: string; ultimo?: string; emissores: string[]; outrosNomes: string[] };
  dns: { a: string[]; aaaa: string[]; mx: string[]; ns: string[]; txt: string[] };
  arquivo?: { primeira?: string; ultima?: string };
  alertas: string[];
  falhas: string[];
}

export const DOMINIO_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export function normalizarDominio(v: string): string {
  return String(v || "").trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "").replace(/^www\./, "").replace(/\.$/, "");
}

const PRIVADO = /^(0\.|10\.|127\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|22[4-9]\.|2[3-5]\d\.)|^(::1?$|f[cd]|fe[89ab]|::ffff:)/i;

async function dns(nome: string, tipo: string): Promise<string[]> {
  const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(nome)}&type=${tipo}`, { signal: AbortSignal.timeout(6000) });
  const j = await r.json();
  return (j.Answer ?? []).filter((a: { type: number }) => a.type === ({ A: 1, AAAA: 28, MX: 15, NS: 2, TXT: 16 } as Record<string, number>)[tipo]).map((a: { data: string }) => a.data.replace(/\.$/, "").replace(/^"|"$/g, ""));
}

/** Só acessa hosts públicos: evita que a função seja usada para alcançar a rede interna. */
async function hostPublico(host: string): Promise<boolean> {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(":")) return !PRIVADO.test(host);
  if (/(^|\.)(localhost|internal|local|lan|supabase\.co|supabase\.in)$/i.test(host)) return false;
  const ips = [...await dns(host, "A").catch(() => []), ...await dns(host, "AAAA").catch(() => [])];
  return ips.length > 0 && ips.every((ip) => !PRIVADO.test(ip));
}

function cpfCnpjValido(d: string): boolean {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (n: number) => { const p = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = p.reduce((a, w, i) => a + w * +d[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  return calc(12) === +d[12] && calc(13) === +d[13];
}
const unicos = <T>(l: T[]) => [...new Set(l)];

const TECNOLOGIAS: [string, RegExp][] = [
  ["WordPress", /wp-content|wp-includes|<meta name="generator" content="WordPress/i], ["WooCommerce", /woocommerce/i], ["Shopify", /cdn\.shopify\.com|Shopify\.theme/i],
  ["Nuvemshop", /nuvemshop|tiendanube|d26lpennugtm8s\.cloudfront\.net/i], ["Loja Integrada", /lojaintegrada/i], ["Tray", /tray\.com\.br|traycorp/i], ["VTEX", /vtex(assets|commercestable|\.com)/i],
  ["Wix", /wixstatic\.com|_wixCIDX|wix-code/i], ["Squarespace", /squarespace\.com/i], ["Magento", /Magento|mage\/cookies/i], ["PrestaShop", /prestashop/i], ["OpenCart", /catalog\/view\/theme|route=common\/home/i],
  ["Yampi", /yampi/i], ["Cartpanda", /cartpanda/i], ["Kiwify", /kiwify/i], ["Hotmart", /hotmart/i], ["Bagy", /bagy\.com\.br/i], ["Elementor", /elementor/i],
  ["Next.js", /__NEXT_DATA__|\/_next\//], ["React", /data-reactroot|react-dom/i], ["Vue.js", /data-v-[0-9a-f]{8}|vue(\.min)?\.js/i], ["Laravel", /laravel_session|XSRF-TOKEN/i], ["PHP", /PHPSESSID|\.php\b/i],
  ["Cloudflare", /__cf_bm|cf-ray|cloudflare/i], ["Mercado Pago", /mercadopago/i], ["PagSeguro", /pagseguro/i], ["Pagar.me", /pagar\.me/i], ["Asaas", /asaas/i], ["Appmax", /appmax/i], ["Stripe", /js\.stripe\.com/i],
  ["Kit de phishing (formulário de cartão/senha)", /name=["']?(cvv|cvc|card_?number|numero_?cartao|senha_?cartao)["'\s>]/i],
];

export async function analisarSite(entrada: string, aoEvento: (e: EventoSite) => void = () => {}): Promise<ResultadoSite> {
  const dominio = normalizarDominio(entrada);
  if (!DOMINIO_RE.test(dominio)) throw new Error("Domínio inválido.");
  const res: ResultadoSite = {
    dominio, inicio: new Date().toISOString(), fim: "", saltos: [], tecnologias: [],
    pagina: { emails: [], telefones: [], whatsapp: [], cnpjs: [], pix: [], redes: [], rastreadores: [], cripto: [] },
    dns: { a: [], aaaa: [], mx: [], ns: [], txt: [] }, alertas: [], falhas: [],
  };
  const etapa = async (nome: string, fn: () => Promise<void>) => {
    try { await fn(); aoEvento({ tipo: "etapa", etapa: nome, ok: true }); } catch (e) { res.falhas.push(`${nome} (${e instanceof Error ? e.message : "falha"})`); aoEvento({ tipo: "etapa", etapa: nome, ok: false }); }
  };

  await Promise.all([
    etapa("Página e redirecionamentos", async () => {
      let url = `https://${dominio}/`, html = "", ultima: Response | null = null;
      for (let i = 0; i < 10; i++) {
        const u = new URL(url);
        if (!/^https?:$/.test(u.protocol) || !(await hostPublico(u.hostname))) { res.alertas.push(`Redirecionamento para endereço não público bloqueado: ${url}`); break; }
        let r: Response;
        try { r = await fetch(url, { redirect: "manual", headers: { "User-Agent": agente(), "Accept-Language": "pt-BR,pt;q=0.9" }, signal: AbortSignal.timeout(12000) }); }
        catch (e) { if (i === 0 && url.startsWith("https://")) { url = `http://${dominio}/`; res.alertas.push("O site não respondeu em HTTPS; tentado HTTP."); continue; } throw e; }
        const local = r.headers.get("location") ?? undefined;
        res.saltos.push({ url, status: r.status, local });
        if (r.status >= 300 && r.status < 400 && local) { await r.body?.cancel(); url = new URL(local, url).href; continue; }
        ultima = r; html = await lerCorpo(r, 1_500_000); break;
      }
      // redirecionamento por meta refresh ou JavaScript simples
      const meta = html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+url=([^"'>\s]+)/i)?.[1] ?? html.match(/(?:window\.)?location(?:\.href)?\s*=\s*["'](https?:\/\/[^"']+)/i)?.[1];
      if (meta) res.alertas.push(`A página redireciona por script/meta para: ${meta}`);
      if (!ultima) return;
      const h = ultima.headers, cab: [string, string][] = [];
      for (const k of ["server", "x-powered-by", "via", "x-served-by", "cf-ray", "x-hosting-provider", "content-type", "strict-transport-security", "content-security-policy", "x-frame-options", "last-modified"]) { const v = h.get(k); if (v) cab.push([k, v.slice(0, 300)]); }
      const cookies = (h.getSetCookie?.() ?? []).map((c) => c.split("=")[0]).filter(Boolean);
      const titulo = (html.match(/<title[^>]*>([\s\S]{0,300}?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
      const descricao = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,400})/i)?.[1] ?? html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{0,400})/i)?.[1] ?? "").trim();
      res.final = { url: res.saltos.at(-1)!.url, status: ultima.status, titulo, descricao, cabecalhos: cab, cookies };
      const tudo = html + "\n" + cab.map((c) => c.join(": ")).join("\n") + "\n" + cookies.join(" ");
      res.tecnologias = TECNOLOGIAS.filter(([, re]) => re.test(tudo)).map(([n]) => n);
      const gen = html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']{1,80})/i)?.[1]; if (gen) res.tecnologias.push(`Gerador: ${gen}`);
      // dados de contato e pivôs
      const texto = html.replace(/<script[\s\S]*?<\/script>/gi, (s) => s.length < 20000 ? s : "").replace(/&#64;|&commat;/g, "@");
      const p = res.pagina;
      p.emails = unicos((texto.match(/[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi) ?? []).map((e) => e.toLowerCase()).filter((e) => !/\.(png|jpe?g|gif|svg|webp|css|js)$|sentry|example\.|wixpress|@2x|@3x/.test(e))).slice(0, 20);
      p.whatsapp = unicos((texto.match(/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=|whatsapp\.com\/send\?phone=)\+?(\d{10,15})/gi) ?? []).map((m) => "+" + m.replace(/\D/g, "").replace(/^(?!55)(\d{10,11})$/, "55$1"))).slice(0, 10);
      p.telefones = unicos((texto.replace(/<[^>]+>/g, " ").match(/(?:\+?55\s?)?\(?\b[1-9]\d\)?\s?9?\d{4}[-\s]\d{4}\b/g) ?? []).map((t) => t.trim())).slice(0, 15);
      p.cnpjs = unicos((texto.match(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g) ?? []).map((c) => c.replace(/\D/g, "")).filter(cpfCnpjValido)).map((d) => d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")).slice(0, 10);
      p.pix = unicos(texto.match(/000201[0-9A-Za-z .,:/@*_+\-%]{20,}?6304[0-9A-Fa-f]{4}/g) ?? []).slice(0, 5);
      p.cripto = unicos(texto.match(/\b(?:bc1[ac-hj-np-z02-9]{25,62}|T[1-9A-HJ-NP-Za-km-z]{33}|0x[a-fA-F0-9]{40})\b/g) ?? []).slice(0, 10);
      p.redes = unicos((texto.match(/https?:\/\/(?:www\.)?(?:instagram\.com|facebook\.com|tiktok\.com\/@|t\.me|youtube\.com\/(?:@|channel\/)|x\.com|twitter\.com|kwai\.com\/@)[A-Za-z0-9_.@/-]{2,80}/gi) ?? [])
        .map((u) => u.replace(/\/$/, "")).filter((u) => !/\/(sharer|share|intent|plugins|dialog|tr\?|p\/|reel\/)/i.test(u))).slice(0, 15);
      const rast: [string, string][] = [];
      for (const m of texto.matchAll(/\b(G-[A-Z0-9]{6,12}|UA-\d{4,10}-\d{1,3}|GTM-[A-Z0-9]{5,9}|AW-\d{8,12})\b/g)) rast.push(["Google (Analytics/Tag Manager/Ads)", m[1]]);
      for (const m of texto.matchAll(/fbq\(\s*['"]init['"]\s*,\s*['"](\d{10,20})/g)) rast.push(["Pixel do Facebook/Meta", m[1]]);
      for (const m of texto.matchAll(/ttq\.load\(\s*['"]([A-Z0-9]{15,25})/g)) rast.push(["Pixel do TikTok", m[1]]);
      for (const m of texto.matchAll(/pub-(\d{16})/g)) rast.push(["Google AdSense", "pub-" + m[1]]);
      for (const m of texto.matchAll(/clarity\.ms\/tag\/([a-z0-9]{8,12})/g)) rast.push(["Microsoft Clarity", m[1]]);
      p.rastreadores = unicos(rast.map((r) => r.join("|"))).map((s) => s.split("|") as [string, string]);
      if (res.tecnologias.some((t) => t.startsWith("Kit de phishing"))) res.alertas.push("A página tem campo de número de cartão, CVV ou senha de cartão.");
    }),
    etapa("Registro do domínio (RDAP)", async () => {
      const base = /\.br$/.test(dominio) ? "https://rdap.registro.br/domain/" : "https://rdap.org/domain/";
      const reg = dominio.split(".").slice(/\.(com|net|org|gov|edu|blog|app|art|eco|ind|tur|adv|eng|med|nom)\.br$/.test(dominio) ? -3 : -2).join(".");
      const r = await fetch(base + reg, { headers: { Accept: "application/rdap+json" }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`RDAP ${r.status}`);
      const j = await r.json();
      const ev = (a: string) => j.events?.find((e: { eventAction: string }) => e.eventAction === a)?.eventDate;
      const ents = j.entities ?? [];
      const vc = (e: { vcardArray?: [string, unknown[][]] }, k: string) => (e?.vcardArray?.[1] ?? []).find((x) => x[0] === k)?.[3] as string | undefined;
      const titular = ents.find((e: { roles?: string[] }) => e.roles?.includes("registrant"));
      const registrador = ents.find((e: { roles?: string[] }) => e.roles?.includes("registrar"));
      const doc = (titular?.publicIds ?? []).map((p: { identifier: string }) => p.identifier)[0];
      res.registro = { criado: ev("registration"), expira: ev("expiration"), alterado: ev("last changed"), registrador: vc(registrador, "fn"), titular: vc(titular, "fn"), documento: doc, servidores: (j.nameservers ?? []).map((n: { ldhName: string }) => n.ldhName.toLowerCase()) };
      const dias = res.registro.criado ? (Date.now() - new Date(res.registro.criado).getTime()) / 86400000 : NaN;
      if (dias < 90) res.alertas.push(`Domínio registrado há ${Math.max(0, Math.round(dias))} dia(s): sites de golpe costumam ser recém-criados.`);
    }),
    etapa("Certificados (crt.sh)", async () => {
      const r = await fetch(`https://crt.sh/?q=${encodeURIComponent(dominio)}&output=json`, { signal: AbortSignal.timeout(25000), headers: { "User-Agent": "PlantaoCheck" } });
      if (!r.ok) throw new Error(`crt.sh ${r.status}`);
      const l: { not_before: string; issuer_name: string; name_value: string }[] = await r.json();
      if (!l.length) { res.certificados = { total: 0, emissores: [], outrosNomes: [] }; return; }
      const datas = l.map((c) => c.not_before).sort();
      const nomes = unicos(l.flatMap((c) => c.name_value.toLowerCase().split("\n")).map((n) => n.replace(/^\*\./, "")))
        .filter((n) => n !== dominio && !n.endsWith("." + dominio) && n !== "www." + dominio);
      res.certificados = { total: l.length, primeiro: datas[0], ultimo: datas.at(-1), emissores: unicos(l.map((c) => (c.issuer_name.match(/O=("[^"]+"|[^,]+)/)?.[1] ?? c.issuer_name).replace(/"/g, "").replace(/,? (LLC|Inc\.?|Ltd\.?)$/, "").trim())).slice(0, 6), outrosNomes: nomes.slice(0, 40) };
    }),
    etapa("DNS", async () => {
      const [a, aaaa, mx, ns, txt] = await Promise.all(["A", "AAAA", "MX", "NS", "TXT"].map((t) => dns(dominio, t).catch(() => [])));
      res.dns = { a, aaaa, mx: mx.map((m) => m.split(" ").pop()!), ns, txt: txt.map((t) => t.slice(0, 200)).slice(0, 15) };
    }),
    etapa("Arquivo da Web (Wayback)", async () => {
      // a captura "mais próxima" de 1990 é a primeira; a de hoje, a última
      const q = (ts: string) => fetch(`https://archive.org/wayback/available?url=${encodeURIComponent(dominio)}&timestamp=${ts}`, { signal: AbortSignal.timeout(15000) }).then((r) => r.json()).then((j) => j?.archived_snapshots?.closest?.timestamp as string | undefined).catch(() => undefined);
      const [p, u] = await Promise.all([q("19900101"), q(new Date().toISOString().slice(0, 10).replace(/-/g, ""))]);
      const iso = (t?: string) => (t ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(8, 10)}:${t.slice(10, 12)}:00Z` : undefined);
      res.arquivo = { primeira: iso(p), ultima: iso(u) };
    }),
  ]);
  res.fim = new Date().toISOString();
  return res;
}
