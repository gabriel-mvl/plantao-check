/* ============================================================
   PLANTÃO CHECK — Provedor por IP, domínio ou e-mail
   Consulta RDAP (Registro.br, LACNIC, ARIN…), ipinfo.io e DNS do
   Google direto do navegador. Gera ofício, representação e relatório
   em PDF com fontes, hashes das respostas e QR codes de conferência.
   ============================================================ */

/* ============================================================
   2. PROVEDOR POR IP, DOMÍNIO OU E-MAIL
   ============================================================ */
const PROV = { ultimo: null, fontes: [], alvo: null, consultadoEm: null, conferir: [] };

const ipv4Re = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
function ehIPv6(s) { return /^[0-9a-f:]+$/i.test(s) && s.includes(':') && s.split(':').length >= 3; }

function ipEspecial(ip) {
  if (ehIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === '::1' || l.startsWith('fe80') || l.startsWith('fc') || l.startsWith('fd')) return 'endereço IPv6 interno (rede local); não identifica ninguém na internet';
    return null;
  }
  const [a, b] = ip.split('.').map(Number);
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return 'endereço de rede interna (privado); não identifica ninguém na internet. Peça o IP público ao provedor da aplicação';
  if (a === 100 && b >= 64 && b <= 127) return 'faixa de CGNAT (100.64.0.0/10): endereço interno da operadora, não é o IP público. Peça à aplicação o IP público e a porta lógica';
  if (a === 127) return 'endereço local (loopback); não identifica ninguém';
  return null;
}

function rdapEntidades(obj, out = []) {
  for (const e of obj?.entities || []) {
    const v = (e.vcardArray && e.vcardArray[1]) || [];
    const get = (k) => (v.find((x) => x[0] === k) || [])[3];
    out.push({
      papeis: e.roles || [], handle: e.handle || '',
      nome: get('fn') || '', email: get('email') || '',
      docs: (e.publicIds || []).map((p) => `${(p.type || '').toUpperCase()} ${p.identifier}`),
    });
    rdapEntidades(e, out);
  }
  return out;
}
function rdapEvento(obj, acao) {
  const ev = (obj?.events || []).find((x) => x.eventAction === acao);
  return ev ? new Date(ev.eventDate) : null;
}
/** Busca JSON; com rótulo, registra a fonte (endereço, horário e hash da resposta) para o relatório. */
async function obterJson(url, ms = 20000, rotulo) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { Accept: 'application/rdap+json, application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const txt = await r.text();
  if (rotulo && PROV.fontes) PROV.fontes.push({ rotulo, url, final: r.url || url, quando: new Date(), hash: await sha256Texto(txt), bruto: txt });
  return JSON.parse(txt);
}

function renderProvedor() {
  setTitle('Provedor por IP, domínio ou e-mail');
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Provedor por IP, domínio ou e-mail</h1>
        <p>Descubra quem responde por um endereço IP, site ou e-mail, consultando os registros públicos (Registro.br, LACNIC, ARIN e demais registros regionais), e gere o ofício ou a representação.</p>
      </header>
      <section class="card">
        <div class="card-body">
          <div class="field"><label for="provAlvo">IP, domínio, endereço de site ou e-mail</label>
            <input type="text" id="provAlvo" class="mono" autocomplete="off" spellcheck="false" placeholder="Ex.: 177.33.10.20 · 2804:14c::1 · golpe.com.br · nome@provedor.com" /></div>
          <div id="provIpCampos" class="hidden">
            <div class="form-grid">
              <div class="field"><label for="provData">Data do acesso</label><input type="date" id="provData" /></div>
              <div class="field"><label for="provHora">Hora (com segundos)</label><input type="time" id="provHora" step="1" /></div>
              <div class="field"><label for="provFuso">Fuso da hora informada</label>
                <select id="provFuso">
                  <option value="+00:00">UTC / GMT (padrão nos registros das plataformas)</option>
                  <option value="-03:00">Horário de Brasília (UTC−3)</option>
                  <option value="-02:00">Fernando de Noronha (UTC−2)</option>
                  <option value="-04:00">Amazonas, MT, MS, RO, RR (UTC−4)</option>
                  <option value="-05:00">Acre (UTC−5)</option>
                </select></div>
              <div class="field"><label for="provPorta">Porta lógica de origem <span class="opt-tag">(se houver)</span></label>
                <input type="text" id="provPorta" inputmode="numeric" maxlength="5" placeholder="Ex.: 51234" /></div>
            </div>
            <p class="list-sub" id="provConversao"></p>
          </div>
          <button type="button" class="btn btn-primary" id="provConsultar">${icon('search', 'sm')}Consultar</button>
        </div>
      </section>
      <div id="provResultado"></div>
    </div>`);
  const alvo = $('provAlvo');
  const atualizar = () => {
    const t = provNormalizar(alvo.value);
    $('provIpCampos').classList.toggle('hidden', t.tipo !== 'ip');
    provConversao();
  };
  alvo.addEventListener('input', atualizar);
  ['provData', 'provHora', 'provFuso'].forEach((id) => $(id).addEventListener('input', provConversao));
  alvo.addEventListener('keydown', (e) => { if (e.key === 'Enter') provConsultar(); });
  $('provConsultar').addEventListener('click', provConsultar);
  const q = new URLSearchParams(location.hash.split('?')[1] || '').get('q');
  if (q) { alvo.value = q; atualizar(); if (provNormalizar(q).tipo !== 'ip') provConsultar(); }
}

function provNormalizar(v) {
  let s = String(v || '').trim();
  if (!s) return { tipo: null };
  if (s.includes('@') && !s.includes('/')) {
    const dom = s.split('@').pop().toLowerCase().replace(/[>\s]/g, '');
    return { tipo: 'email', valor: s, dominio: dom };
  }
  const semPorta = s.replace(/^\[([^\]]+)\](:\d+)?$/, '$1');
  if (ipv4Re.test(semPorta.replace(/:\d+$/, ''))) {
    const [ip, porta] = semPorta.split(':');
    return { tipo: 'ip', valor: ip, porta };
  }
  if (ehIPv6(semPorta)) return { tipo: 'ip', valor: semPorta.toLowerCase() };
  s = s.replace(/^[a-z]+:\/\//i, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').toLowerCase().replace(/^www\./, '');
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(s)) return { tipo: 'dominio', valor: s };
  return { tipo: null };
}

function provMomento() {
  const d = $('provData')?.value, h = $('provHora')?.value, f = $('provFuso')?.value;
  if (!d || !h) return null;
  const hh = h.length === 5 ? h + ':00' : h;
  const dt = new Date(`${d}T${hh}${f}`);
  return isNaN(dt) ? null : dt;
}
function utcTexto(dt) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(dt.getUTCDate())}/${p(dt.getUTCMonth() + 1)}/${dt.getUTCFullYear()} ${p(dt.getUTCHours())}:${p(dt.getUTCMinutes())}:${p(dt.getUTCSeconds())} UTC`;
}
function provConversao() {
  const el = $('provConversao'); if (!el) return;
  const dt = provMomento();
  el.textContent = dt ? `Equivale a ${utcTexto(dt)} — ${OF.dataHora(dt)} no horário de Brasília (UTC−3).` : 'Informe data, hora com segundos e o fuso exatamente como constam no registro recebido.';
}

async function provConsultar() {
  const t = provNormalizar($('provAlvo').value);
  const out = $('provResultado');
  if (!t.tipo) { out.innerHTML = `<div class="callout warn">${icon('triangle-alert')}<span>Não reconheci um IP, domínio ou e-mail válido.</span></div>`; return; }
  if (t.porta && !$('provPorta').value) $('provPorta').value = t.porta;
  out.innerHTML = `<div class="empty">${icon('loader-circle', 'spin')}Consultando registros públicos…</div>`;
  PROV.fontes = []; PROV.conferir = []; PROV.alvo = t; PROV.consultadoEm = new Date();
  PROV.momento = t.tipo === 'ip' ? provMomento() : null; PROV.porta = t.tipo === 'ip' ? $('provPorta').value.trim() : '';
  try {
    if (t.tipo === 'ip') await provIP(t.valor, out);
    else await provDominio(t, out);
    if (out.querySelector('.of-kv')) out.insertAdjacentHTML('afterbegin', provBarraRelatorio());
  } catch (e) {
    out.innerHTML = `<div class="callout warn">${icon('triangle-alert')}<span>Não foi possível consultar agora (${esc(e.message)}). Tente de novo em instantes ou use o WHOIS do <a href="https://registro.br/tecnologia/ferramentas/whois/" target="_blank" rel="noopener noreferrer">Registro.br</a>.</span></div>`;
  }
}

function linhasKV(pares) {
  return `<dl class="of-kv">${pares.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
}

async function provIP(ip, out) {
  const especial = ipEspecial(ip);
  if (especial) { out.innerHTML = `<div class="callout warn">${icon('triangle-alert')}<span>${esc(ip)}: ${esc(especial)}.</span></div>`; return; }
  const [rdap, info] = await Promise.allSettled([obterJson('https://rdap.org/ip/' + ip, 20000, 'RDAP — registro do bloco de endereços IP'), obterJson(`https://ipinfo.io/${ip}/json`, 20000, 'ipinfo.io — rede, nome reverso e localização aproximada')]);
  if (rdap.status !== 'fulfilled') throw rdap.reason;
  const r = rdap.value; const inf = info.status === 'fulfilled' ? info.value : {};
  const ents = rdapEntidades(r);
  const tit = ents.find((x) => x.papeis.includes('registrant')) || ents.find((x) => x.papeis.includes('administrative')) || {};
  const abuso = ents.find((x) => x.papeis.includes('abuse') && x.email) || ents.find((x) => x.email) || {};
  const asn = (inf.org || '').match(/^AS(\d+)/)?.[1] || r.nicbr_autnum || '';
  const titNome = tit.nome || (inf.org || '').replace(/^AS\d+\s*/, '') || r.name || 'Não identificado';
  const doc = (tit.docs || []).join(', ');
  const v6 = ehIPv6(ip);
  const fonteIp = PROV.fontes.find((f) => f.rotulo.startsWith('RDAP'));
  PROV.conferir = [
    ...((r.country === 'BR' || /registro\.br/.test(fonteIp?.final || '')) ? [{ rotulo: 'WHOIS do Registro.br', url: 'https://registro.br/tecnologia/ferramentas/whois/?search=' + encodeURIComponent(ip) }] : []),
    { rotulo: 'Registro RDAP consultado', url: fonteIp?.final || 'https://rdap.org/ip/' + ip },
  ];
  PROV.ultimo = { tipo: 'ip', ip, titular: titNome, doc, abuso: abuso.email || '', asn, bloco: r.handle || `${r.startAddress} – ${r.endAddress}`, pais: r.country || inf.country || '' };

  const porta = $('provPorta').value.trim();
  const dt = provMomento();
  out.innerHTML = `
    <section class="card">
      <div class="card-head"><div><h2>${esc(titNome)}</h2><p>Titular do bloco de endereços IP</p></div></div>
      <div class="card-body">
        ${linhasKV([
          ['IP', `<span class="mono">${esc(ip)}</span> (${v6 ? 'IPv6' : 'IPv4'})`],
          ['CNPJ / documento', doc ? esc(doc) : ''],
          ['Sistema autônomo (ASN)', asn ? `AS${esc(asn)}` : ''],
          ['Bloco', esc(PROV.ultimo.bloco)],
          ['País', esc(PROV.ultimo.pais)],
          ['Contato de abuso', abuso.email ? `<a href="mailto:${esc(abuso.email)}">${esc(abuso.email)}</a>` : ''],
          ['Nome reverso', inf.hostname ? `<span class="mono">${esc(inf.hostname)}</span>` : ''],
          ['Localização aproximada', [inf.city, inf.region].filter(Boolean).map(esc).join(', ') ? `${[inf.city, inf.region].filter(Boolean).map(esc).join(', ')} <span class="list-sub">(estimativa comercial; não serve como endereço do usuário)</span>` : ''],
          ['Registro', rdapEvento(r, 'registration') ? esc(OF.dataHora(rdapEvento(r, 'registration'))) : ''],
        ])}
        ${!v6 && !porta ? `<div class="callout warn" style="margin-top:.75rem">${icon('triangle-alert')}<span><strong>Porta lógica:</strong> operadoras compartilham o mesmo IPv4 entre vários clientes (CGNAT). Sem a porta lógica de origem, o provedor pode não conseguir identificar o assinante. Peça a porta à plataforma de onde veio o IP.</span></div>` : ''}
        ${!dt ? `<div class="callout" style="margin-top:.75rem">${icon('info')}<span>Preencha data, hora (com segundos) e fuso para gerar o ofício. Use o fuso exatamente como veio no registro: plataformas costumam informar em UTC.</span></div>` : ''}
      </div>
    </section>
    ${dt ? provDocumentosIP(PROV.ultimo, porta, dt) : ''}`;
}

function provDocumentosIP(p, porta, dt) {
  const u = profileUnit();
  const cidade = u?.mun || '[cidade]';
  const momento = `${utcTexto(dt)} (equivalente a ${OF.dataHora(dt)}, horário de Brasília)`;
  const portaTxt = porta ? `porta lógica de origem ${porta}` : 'porta lógica de origem não informada';
  const destinatario = `${p.titular}${p.doc ? ` (${p.doc})` : ''}`;

  const oficio = `OFÍCIO Nº ____/${new Date().getFullYear()}
${u?.nome || '[unidade]'}

${cidade}, ${OF.extenso()}.

A(o) ${destinatario}
${p.abuso ? `Contato: ${p.abuso}\n` : ''}
Assunto: Requisição de dados cadastrais — [procedimento nº ___]

Senhor(a) Responsável,

No interesse do [procedimento nº ___], que apura [descrever o fato], com fundamento no art. 2º, § 2º, da Lei nº 12.830/2013, no art. 10, § 3º, da Lei nº 12.965/2014 (Marco Civil da Internet) e no art. 11 do Decreto nº 8.771/2016, REQUISITO, no prazo de 5 (cinco) dias, os dados cadastrais (qualificação pessoal, filiação e endereço) do usuário ao qual estava atribuído o seguinte acesso:

• Endereço IP: ${p.ip}
• ${portaTxt.charAt(0).toUpperCase() + portaTxt.slice(1)}
• Data e hora: ${momento}

Requisito, ainda, que os registros de conexão correspondentes sejam preservados (art. 13, § 2º, da Lei nº 12.965/2014), até ulterior deliberação judicial.

As informações são sigilosas e destinam-se exclusivamente à investigação. A resposta deve ser encaminhada a esta unidade policial${u?.end ? ` (${u.end}${u.bairro ? ', ' + u.bairro : ''}, ${cidade}/SP)` : ''}.

Atenciosamente,

[Nome]
Delegado(a) de Polícia`;

  const repr = `EXCELENTÍSSIMO(A) SENHOR(A) JUIZ(A) DE DIREITO DA ___ VARA CRIMINAL DA COMARCA DE ${cidade.toUpperCase()}

[Procedimento nº ___]

A Autoridade Policial que esta subscreve, no exercício de suas atribuições, vem REPRESENTAR pelo AFASTAMENTO DO SIGILO DE REGISTROS DE CONEXÃO E DADOS CADASTRAIS, com fundamento nos arts. 10, § 1º, e 22 da Lei nº 12.965/2014 (Marco Civil da Internet), pelos motivos a seguir expostos.

1. DOS FATOS
[Resumo do fato investigado e de como o endereço IP foi obtido (ex.: informado pela plataforma ___ em resposta a ___).]

2. DOS REQUISITOS LEGAIS (art. 22, parágrafo único, da Lei nº 12.965/2014)
I – Fundados indícios da ocorrência do ilícito: [indicar elementos: BO, declarações, prints, laudos].
II – Justificativa da utilidade dos registros: o endereço IP abaixo foi utilizado [na criação da conta/no acesso/no envio da mensagem] relacionado ao fato, e a identificação do assinante é indispensável para a autoria.
III – Período: ${momento}.

3. DO PEDIDO
Requer seja determinado a ${destinatario} que forneça, no prazo de 5 (cinco) dias, os dados cadastrais (nome, CPF/CNPJ, filiação, endereço, telefones e e-mails) do assinante ao qual estava atribuído o endereço IP ${p.ip}, ${portaTxt}, em ${momento}, bem como os respectivos registros de conexão, sob sigilo.

Termos em que pede deferimento.

${cidade}, ${OF.extenso()}.

[Nome]
Delegado(a) de Polícia`;

  return OF.blocoTexto('provOficio', 'Ofício de requisição de dados cadastrais', oficio,
    'Revise os campos entre colchetes. Muitos provedores só vinculam IP a assinante com ordem judicial; se recusarem, use a representação abaixo.')
    + OF.blocoTexto('provRepr', 'Representação por afastamento de sigilo (art. 22 do Marco Civil)', repr,
      'Os três requisitos do art. 22 precisam estar preenchidos com os elementos do caso.');
}

const PROVEDORES_EMAIL = [
  [/google|gmail/, 'Google (Gmail / Google Workspace)'], [/outlook|hotmail|microsoft|live\.com/, 'Microsoft (Outlook / Microsoft 365)'],
  [/yahoo/, 'Yahoo'], [/icloud|apple|me\.com/, 'Apple (iCloud)'], [/uol|bol/, 'UOL / BOL'], [/terra/, 'Terra'],
  [/protonmail|proton\.ch/, 'Proton Mail (Suíça)'], [/zoho/, 'Zoho'], [/locaweb/, 'Locaweb'], [/hostgator/, 'HostGator'], [/titan/, 'Titan Email'],
];

async function provDominio(t, out) {
  const dom = t.tipo === 'email' ? t.dominio : t.valor;
  const ehBr = dom.endsWith('.br');
  const [rdap, dnsA, dnsMx] = await Promise.allSettled([
    obterJson((ehBr ? 'https://rdap.registro.br/domain/' : 'https://rdap.org/domain/') + dom, 20000, 'RDAP — registro do domínio'),
    obterJson(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=A`, 20000, 'DNS (Google) — endereço IP do site'),
    t.tipo === 'email' ? obterJson(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=MX`, 20000, 'DNS (Google) — servidor de e-mail') : Promise.resolve(null),
  ]);
  const r = rdap.status === 'fulfilled' ? rdap.value : null;
  const ents = r ? rdapEntidades(r) : [];
  const tit = ents.find((x) => x.papeis.includes('registrant')) || {};
  const registrar = ents.find((x) => x.papeis.includes('registrar')) || {};
  const ips = dnsA.status === 'fulfilled' ? (dnsA.value?.Answer || []).filter((a) => a.type === 1).map((a) => a.data) : [];
  const mx = dnsMx.status === 'fulfilled' && dnsMx.value ? (dnsMx.value.Answer || []).filter((a) => a.type === 15).map((a) => a.data.split(' ').pop().replace(/\.$/, '')) : [];
  let hospedagem = null;
  if (ips[0]) {
    try {
      const ri = await obterJson('https://rdap.org/ip/' + ips[0], 20000, 'RDAP — bloco IP da hospedagem');
      const ei = rdapEntidades(ri);
      const ti = ei.find((x) => x.papeis.includes('registrant')) || {};
      hospedagem = { nome: ti.nome || ri.name || '', doc: ti.docs.join(', '), abuso: (ei.find((x) => x.papeis.includes('abuse') && x.email) || {}).email || '' };
    } catch (e) { /* sem hospedagem */ }
  }
  const fonteDom = PROV.fontes.find((f) => f.rotulo === 'RDAP — registro do domínio');
  PROV.conferir = [
    ...(ehBr ? [{ rotulo: 'WHOIS do Registro.br', url: 'https://registro.br/tecnologia/ferramentas/whois/?search=' + encodeURIComponent(dom) }]
      : [{ rotulo: 'Consulta da ICANN', url: 'https://lookup.icann.org/pt/lookup?name=' + encodeURIComponent(dom) }]),
    ...(fonteDom ? [{ rotulo: 'Registro RDAP consultado', url: fonteDom.final }] : []),
  ];
  const provEmail = mx.length ? (PROVEDORES_EMAIL.find(([re]) => mx.some((m) => re.test(m))) || [])[1] : null;
  const criado = rdapEvento(r, 'registration'), expira = rdapEvento(r, 'expiration'), alterado = rdapEvento(r, 'last changed');
  const recente = criado && Date.now() - criado.getTime() < 90 * 86400000;

  out.innerHTML = `
    <section class="card">
      <div class="card-head"><div><h2 class="mono">${esc(dom)}</h2><p>${t.tipo === 'email' ? `Domínio do e-mail ${esc(t.valor)}` : 'Domínio'}</p></div></div>
      <div class="card-body">
        ${!r ? `<div class="callout warn">${icon('triangle-alert')}<span>O registro do domínio não respondeu ou o domínio não existe. ${ehBr ? '' : 'Alguns domínios estrangeiros não têm registro público consultável.'}</span></div>` : ''}
        ${linhasKV([
          ['Titular', tit.nome ? esc(tit.nome) : (r ? '<span class="list-sub">oculto pelo registro (privacidade)</span>' : '')],
          ['CPF / CNPJ', tit.docs?.length ? esc(tit.docs.join(', ')) : ''],
          ['Registrador', registrar.nome ? esc(registrar.nome) : (ehBr && r ? 'Registro.br (NIC.br)' : '')],
          ['Criado em', criado ? `${esc(OF.dataHora(criado))}${recente ? ' <span class="pill">recente</span>' : ''}` : ''],
          ['Última alteração', alterado ? esc(OF.dataHora(alterado)) : ''],
          ['Expira em', expira ? esc(OF.dataHora(expira)) : ''],
          ['Servidores DNS', (r?.nameservers || []).map((n) => `<span class="mono">${esc(n.ldhName)}</span>`).join('<br>')],
          ['IP do site', ips.map((i) => `<span class="mono">${esc(i)}</span>`).join(', ')],
          ['Hospedagem', hospedagem ? `${esc(hospedagem.nome)}${hospedagem.doc ? ` (${esc(hospedagem.doc)})` : ''}${hospedagem.abuso ? `<br><a href="mailto:${esc(hospedagem.abuso)}">${esc(hospedagem.abuso)}</a>` : ''}` : ''],
          ['Servidor de e-mail', mx.length ? `${mx.map((m) => `<span class="mono">${esc(m)}</span>`).join('<br>')}${provEmail ? `<br><strong>${esc(provEmail)}</strong>` : ''}` : ''],
        ])}
        ${recente ? `<div class="callout warn" style="margin-top:.75rem">${icon('triangle-alert')}<span>Domínio criado há menos de 90 dias: padrão comum em sites de golpe.</span></div>` : ''}
        ${/cloudflare/i.test(hospedagem?.nome || '') ? `<div class="callout" style="margin-top:.75rem">${icon('info')}<span>O site está atrás da Cloudflare, que esconde a hospedagem real. A Cloudflare informa a hospedagem de origem mediante requisição ou ordem.</span></div>` : ''}
        <div class="copy-bar">
          ${ips[0] ? `<button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('provAlvo').value='${esc(ips[0])}';provConsultar()">${icon('server', 'sm')}Consultar o IP do site</button>` : ''}
          ${t.tipo === 'email' ? `<a class="btn btn-secondary btn-sm" href="#/osint/contas?email=${encodeURIComponent(t.valor)}">${icon('mail-check', 'sm')}Contas vinculadas a este e-mail</a>` : ''}
          <a class="btn btn-ghost btn-sm" href="#/digital/plataformas">${icon('gavel', 'sm')}Como requisitar às plataformas</a>
          ${ehBr ? `<a class="btn btn-ghost btn-sm" href="https://registro.br/tecnologia/ferramentas/whois/?search=${encodeURIComponent(dom)}" target="_blank" rel="noopener noreferrer">${icon('external-link', 'sm')}WHOIS no Registro.br</a>` : ''}
        </div>
      </div>
    </section>`;
}


/* ── Relatório em PDF, com fontes, hashes e QR codes ───────── */
function provBarraRelatorio() {
  return `
    <section class="card">
      <div class="card-body">
        <div class="copy-bar" style="margin-top:0">
          <button type="button" class="btn btn-primary" onclick="provRelatorio()">${icon('printer', 'sm')}Gerar relatório em PDF</button>
          <label class="check-line" style="margin:0"><input type="checkbox" id="provAnexo" checked /> <span>Incluir as respostas completas como anexo</span></label>
        </div>
        <p class="list-sub" style="margin-top:.5rem">O relatório traz data e hora da consulta, cada fonte com o endereço consultado e o hash da resposta, e QR codes para conferência. Na janela de impressão, escolha “Salvar como PDF”.</p>
      </div>
    </section>`;
}

async function provRelatorio() {
  const res = document.querySelector('#provResultado .of-kv');
  if (!res || !PROV.alvo) return;
  const e = esc, quando = PROV.consultadoEm, ass = OF.assinatura();
  const td = 'border:1px solid #000;padding:3px 6px;vertical-align:top;font-size:9.5pt';
  const P = (t) => `<p style="text-align:justify;margin:0 0 9pt">${t}</p>`;
  const tipo = { ip: 'endereço IP', dominio: 'domínio', email: 'endereço de e-mail' }[PROV.alvo.tipo] || 'alvo';
  const titulo = res.closest('.card')?.querySelector('.card-head h2')?.textContent || '';
  const pares = [...document.querySelectorAll('#provResultado .of-kv dt')].map((dt) => [dt.textContent.trim(), dt.nextElementSibling?.innerText.trim() || '']);
  const qrs = await Promise.all(PROV.conferir.map((c) => qrDataUrl(c.url).catch(() => null)));

  let html = P(`Em ${e(OF.dataHora(quando))} (horário de Brasília; ${e(utcTexto(quando))}), ${e(ass.nome || '[nome]')}, ${e(ass.cargo || '[cargo]')}, consultou registros públicos de internet sobre o ${tipo} <strong style="word-break:break-all">${e(PROV.alvo.valor)}</strong>, com o resultado abaixo.`);
  if (PROV.alvo.tipo === 'ip' && PROV.momento) html += P(`Momento de interesse informado: ${e(utcTexto(PROV.momento))} (${e(OF.dataHora(PROV.momento))}, horário de Brasília)${PROV.porta ? `, porta lógica ${e(PROV.porta)}` : ', sem porta lógica informada'}.`);
  html += `<p style="margin:10pt 0 4pt"><strong>1. Resultado${titulo ? ` — ${e(titulo)}` : ''}</strong></p>
    <table style="width:100%;border-collapse:collapse;margin:0 0 10pt">${pares.map(([k, v]) => `<tr><td style="${td};width:32%;font-weight:bold">${e(k)}</td><td style="${td};white-space:pre-line;word-break:break-word">${e(v)}</td></tr>`).join('')}</table>`;
  html += `<p style="margin:10pt 0 4pt"><strong>2. Fontes consultadas</strong></p>
    <table style="width:100%;border-collapse:collapse;margin:0 0 6pt"><thead><tr><th style="${td}">Fonte</th><th style="${td}">Endereço consultado</th><th style="${td}">Resposta</th></tr></thead><tbody>
    ${PROV.fontes.map((f) => `<tr><td style="${td}">${e(f.rotulo)}</td><td style="${td};word-break:break-all;font-size:8.5pt">${e(f.final)}</td><td style="${td};font-size:8.5pt">${e(OF.dataHora(f.quando))}<br><span style="font-family:monospace;font-size:7.5pt;word-break:break-all">SHA-256 ${e(f.hash)}</span></td></tr>`).join('')}
    </tbody></table>`;
  html += P('<span style="font-size:9.5pt">O hash SHA-256 identifica exatamente a resposta recebida de cada fonte no momento da consulta. Os registros podem ser atualizados pelos titulares; por isso a conferência posterior pode mostrar dados diferentes, e as respostas completas podem seguir em anexo.</span>');
  if (PROV.conferir.length) {
    html += `<p style="margin:10pt 0 4pt"><strong>3. Conferência</strong></p><table style="width:100%;border-collapse:collapse;page-break-inside:avoid"><tr>
      ${PROV.conferir.map((c, i) => `<td style="text-align:center;vertical-align:top;padding:4pt;width:${Math.floor(100 / PROV.conferir.length)}%">
        ${qrs[i] ? `<img src="${qrs[i]}" alt="QR code" style="width:110px;height:110px;image-rendering:pixelated" /><br>` : ''}
        <span style="font-size:9pt;font-weight:bold">${e(c.rotulo)}</span><br><span style="font-size:7.5pt;word-break:break-all">${e(c.url)}</span></td>`).join('')}
    </tr></table>`;
  }
  html += `<div style="margin-top:28pt;text-align:center;page-break-inside:avoid">________________________________<br><strong>${e(ass.nome || '[nome]')}</strong><br>${e(ass.cargo || '[cargo]')}</div>`;
  if ($('provAnexo')?.checked) {
    html += `<div style="page-break-before:always"></div><p style="margin:0 0 6pt"><strong>Anexo — respostas completas das fontes</strong></p>`
      + PROV.fontes.map((f) => {
        let corpo = f.bruto;
        try { corpo = JSON.stringify(JSON.parse(f.bruto), null, 1); } catch (err) { /* mantém o texto */ }
        if (corpo.length > 15000) corpo = corpo.slice(0, 15000) + '\n[… trecho omitido; a resposta completa é identificada pelo hash]';
        return `<p style="margin:8pt 0 2pt;font-size:9pt"><strong>${e(f.rotulo)}</strong> — ${e(f.final)}</p><pre style="white-space:pre-wrap;word-break:break-all;font-family:monospace;font-size:6.5pt;line-height:1.25;border:1px solid #999;padding:4pt;margin:0">${e(corpo)}</pre>`;
      }).join('');
  }
  OF.imprimir('Relatório de consulta a registros públicos de internet', html);
}
