/* ============================================================
   PLANTÃO CHECK — Extrator de dados de texto
   Separa de uma conversa, B.O. ou arquivo os dados úteis à investigação
   (telefone, e-mail, CPF/CNPJ, PIX, boleto, placa, conta bancária,
   links, IP, carteira cripto, rastreio, processo, coordenadas) e leva
   cada um à ferramenta certa. Tudo no aparelho.
   Padrões adaptados do OSINT Brazuca Regex (MIT, (c) 2021 osintbrazuca),
   com conferência de dígitos e decodificação de PIX e boleto.
   ============================================================ */

const EX = { texto: '', origem: '', res: null };

/* ── Validações ─────────────────────────────────────────── */
function exCpfValido(d) {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  for (const n of [9, 10]) {
    let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i);
    if (((s * 10) % 11) % 10 !== +d[n]) return false;
  }
  return true;
}
function exCnpjValido(d) {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (n) => { const p = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; const s = p.reduce((a, w, i) => a + w * +d[i], 0) % 11; return s < 2 ? 0 : 11 - s; };
  return calc(12) === +d[12] && calc(13) === +d[13];
}
function exCrc16(s) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
/** Lê os campos TLV (id de 2 dígitos + tamanho de 2 dígitos + valor) do PIX copia e cola. */
function exTlv(s) {
  const o = {}; let i = 0;
  while (i + 4 <= s.length) { const id = s.slice(i, i + 2), n = +s.slice(i + 2, i + 4); if (isNaN(n)) break; o[id] = s.slice(i + 4, i + 4 + n); i += 4 + n; }
  return o;
}
function exPix(br) {
  const t = exTlv(br), ma = exTlv(t['26'] || ''), extra = exTlv(t['62'] || '');
  const crcOk = br.length > 8 && exCrc16(br.slice(0, -4)) === br.slice(-4).toUpperCase();
  return { chave: ma['01'] || '', url: ma['25'] || '', info: ma['02'] || '', nome: t['59'] || '', cidade: t['60'] || '', valor: t['54'] || '', txid: extra['05'] || '', crcOk };
}

const EX_BANCOS = { '001': 'Banco do Brasil', '033': 'Santander', '041': 'Banrisul', '070': 'BRB', '077': 'Inter', '104': 'Caixa', '208': 'BTG Pactual', '212': 'Banco Original', '237': 'Bradesco', '260': 'Nu Pagamentos (Nubank)', '290': 'PagSeguro', '323': 'Mercado Pago', '336': 'C6 Bank', '341': 'Itaú', '380': 'PicPay', '422': 'Safra', '655': 'Votorantim', '745': 'Citibank', '748': 'Sicredi', '756': 'Sicoob', '403': 'Cora', '197': 'Stone', '085': 'Ailos', '136': 'Unicred', '389': 'Mercantil do Brasil', '637': 'Sofisa', '623': 'Pan', '318': 'BMG', '707': 'Daycoval', '746': 'Modal', '074': 'Safra (J. Safra)', '021': 'Banestes', '047': 'Banese', '004': 'Banco do Nordeste', '037': 'Banpará', '003': 'Banco da Amazônia' };
function exBoleto(d) {
  if (d.length === 47) {
    const banco = d.slice(0, 3), fator = +d.slice(33, 37), valor = +d.slice(37) / 100;
    let venc = '';
    if (fator >= 1000) {
      const base = new Date(Date.UTC(1997, 9, 7)); let dt = new Date(base.getTime() + fator * 86400000);
      if (dt < new Date(Date.UTC(2022, 0, 1))) dt = new Date(dt.getTime() + 9000 * 86400000); // fator reiniciou em 22/02/2025
      venc = dt.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
    }
    return { tipo: 'Boleto bancário', banco: `${banco} — ${EX_BANCOS[banco] || 'banco não identificado'}`, valor, venc };
  }
  return { tipo: 'Boleto de arrecadação (conta de consumo, tributo)', banco: '', valor: +d.slice(4, 11) / 100 || 0, venc: '' };
}

/* ── Tipos ───────────────────────────────────────────────── */
// Cada tipo: rótulo, ícone, regex (global) e normalização (null descarta o achado).
const EX_TIPOS = [
  { id: 'pixcc', rotulo: 'PIX copia e cola', icone: 'key-round', re: /000201(?:[0-9A-Za-z .,:/@*_+\-%]){20,}?6304[0-9A-Fa-f]{4}/g,
    norm: (m) => m.trim(), info: (v) => { const p = exPix(v); return [p.nome && `Recebedor: ${p.nome}`, p.cidade && `Cidade: ${p.cidade}`, p.chave && `Chave: ${p.chave}`, p.url && `PIX dinâmico: ${p.url}`, p.valor && `Valor: R$ ${p.valor}`, p.txid && p.txid !== '***' && `Identificador: ${p.txid}`, !p.crcOk && '⚠ Código de verificação não confere (texto alterado ou incompleto)'].filter(Boolean).join(' · '); } },
  { id: 'boleto', rotulo: 'Boleto (linha digitável)', icone: 'file-text', re: /(?<!\d)(?:\d{5}[.\s]?\d{5}\s?\d{5}[.\s]?\d{6}\s?\d{5}[.\s]?\d{6}\s?\d\s?\d{14}|8\d{10}[-\s]?\d\s?\d{11}[-\s]?\d\s?\d{11}[-\s]?\d\s?\d{11}[-\s]?\d)(?!\d)/g,
    norm: (m) => { const d = m.replace(/\D/g, ''); return d.length === 47 || d.length === 48 ? d : null; }, info: (v) => { const b = exBoleto(v); return [b.tipo, b.banco && `Banco emissor: ${b.banco}`, b.valor ? `Valor: R$ ${b.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '', b.venc && `Vencimento: ${b.venc}`].filter(Boolean).join(' · '); } },
  { id: 'email', rotulo: 'E-mail', icone: 'mail', re: /[\w.%+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi, norm: (m) => m.toLowerCase().replace(/\.$/, '') },
  { id: 'pixaleatoria', rotulo: 'Chave PIX aleatória', icone: 'key-round', re: /\b[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi, norm: (m) => m.toLowerCase(),
    info: () => 'Chave aleatória (EVP): o titular e o banco saem por requisição ao Banco Central (DICT) ou à instituição' },
  { id: 'cnpj', rotulo: 'CNPJ', icone: 'building-2', re: /(?<![\d./-])\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?![\d/-]|\.\d)/g, norm: (m) => { const d = m.replace(/\D/g, ''); return exCnpjValido(d) ? d : null; },
    fmt: (d) => d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') },
  { id: 'cpf', rotulo: 'CPF', icone: 'user', re: /(?<![\d./-])\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?![\d/-]|\.\d)/g, norm: (m) => { const d = m.replace(/\D/g, ''); return exCpfValido(d) ? d : null; },
    fmt: (d) => d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4'), info: () => 'Dígitos verificadores conferem' },
  { id: 'cnj', rotulo: 'Processo (CNJ)', icone: 'gavel', re: /\b\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}\b/g, norm: (m) => { const d = m.replace(/\D/g, ''); return d.length === 20 ? d : null; },
    fmt: (d) => d.replace(/^(\d{7})(\d{2})(\d{4})(\d)(\d{2})(\d{4})$/, '$1-$2.$3.$4.$5.$6') },
  { id: 'cripto', rotulo: 'Carteira de criptomoeda', icone: 'key-round', re: /\b(?:bc1[ac-hj-np-z02-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|0x[a-fA-F0-9]{40}|T[1-9A-HJ-NP-Za-km-z]{33})\b/g,
    norm: (m) => m, info: (v) => criptoRede(v)?.nome || '' },
  { id: 'telefone', rotulo: 'Telefone', icone: 'phone', re: /(?<![\w.@/-])(?:\+?55[\s.-]?)?\(?0?[1-9]\d\)?[\s.-]?9?\s?\d{4}[\s.-]?\d{4}(?![\w@-])/g,
    norm: (m) => { const a = typeof telAnalisar === 'function' ? telAnalisar(m) : null; return a?.e164 && !a.especial && /^(Celular|Fixo)/.test(a.tipo) ? a.e164 : null; },
    fmt: (v) => (typeof telAnalisar === 'function' ? telAnalisar(v)?.nacional : v) || v, info: (v) => (typeof telAnalisar === 'function' ? telAnalisar(v)?.tipo : '') },
  { id: 'placa', rotulo: 'Placa de veículo', icone: 'tag', re: /\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/g, norm: (m) => m.replace('-', '').toUpperCase(),
    fmt: (v) => (/^[A-Z]{3}\d{4}$/.test(v) ? v.slice(0, 3) + '-' + v.slice(3) : v), info: (v) => (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(v) ? 'Padrão Mercosul' : 'Padrão antigo') },
  { id: 'conta', rotulo: 'Agência e conta', icone: 'building-2', re: /ag(?:[êe]ncia|\.)?\s*(?:n[º°o.]?\s*)?:?\s*(\d{3,5}(?:-[\dxX])?)[\s,;/]*(?:c\/?c|conta(?:\s+corrente|\s+poupan[çc]a)?|cc|c\.c\.)\s*(?:n[º°o.]?\s*)?:?\s*(\d{3,13}-?[\dxX]?)/gi,
    norm: (m, g) => `Ag. ${g[1]} · Conta ${g[2]}` },
  { id: 'banco', rotulo: 'Banco citado', icone: 'building-2', re: /\b(?:nubank|nu pagamentos|banco inter|inter&co|picpay|mercado pago|pagseguro|pagbank|c6 bank|bradesco|ita[úu]|santander|caixa econ[ôo]mica|banco do brasil|sicoob|sicredi|neon|banco pan|original|will bank|stone|cora|99pay|recargapay|ame digital|efí|gerencianet|asaas|iugu|banco bmg|agibank|banrisul)\b/gi,
    norm: (m) => m.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()) },
  { id: 'social', rotulo: 'Perfil em rede social', icone: 'user-search', re: /\b(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|tiktok\.com\/@?|t\.me|telegram\.me|facebook\.com|fb\.com|x\.com|twitter\.com|kwai\.com\/@?|youtube\.com\/@)\/?[A-Za-z0-9_.@-]{2,60}(?:\/?\?id=\d+)?/gi,
    norm: (m) => { const u = 'https://' + m.replace(/^https?:\/\//i, '').replace(/^(www|m)\./i, ''); return /\/(p|reel|reels|stories|watch|share|posts|status|video|photo|groups)\b/i.test(u) ? null : u.replace(/\/$/, ''); } },
  { id: 'link', rotulo: 'Link / site', icone: 'link', re: /\bhttps?:\/\/[^\s<>"'()]+|\b(?:www\.)[^\s<>"'()]+|\b[a-z0-9][a-z0-9-]{1,62}\.(?:com\.br|net\.br|org\.br|com|net|org|info|online|site|store|shop|xyz|top|club|app|link|me|io|co|br|vip|click|live|pro|cc|tk|ml|ga|cf|gq|lat|icu|sbs|cfd|bond)(?:\/[^\s<>"'()]*)?\b/gi,
    norm: (m) => { const v = m.replace(/[.,;:!?)\]]+$/, ''); if (/@/.test(v) || /(instagram|tiktok|facebook|fb|twitter|x|kwai)\.com|t\.me|telegram\.me|wa\.me|whatsapp\.com/i.test(v)) return null; return v; } },
  { id: 'ip', rotulo: 'Endereço IP', icone: 'server', re: /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])|\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b|\b(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}:?){1,6}\b/gi,
    norm: (m) => (/^(10\.|127\.|192\.168\.|0\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(m) || /^\d+\.\d+\.\d+\.\d+$/.test(m) && m.split('.').every((x) => x === '0') ? null : m.toLowerCase()),
    info: (v) => (/^\d/.test(v) && v.includes('.') ? 'IPv4' : 'IPv6') },
  { id: 'rastreio', rotulo: 'Rastreio (Correios)', icone: 'search', re: /\b[A-Z]{2}\d{9}[A-Z]{2}\b/g, norm: (m) => m },
  { id: 'gps', rotulo: 'Coordenadas', icone: 'map-pin', re: /-\d{1,2}\.\d{4,},\s*-\d{1,3}\.\d{4,}/g, norm: (m) => m.replace(/\s+/g, '') },
];

/** Ações por tipo: [rótulo, url ou rota interna]. */
function exAcoes(t, v) {
  const e = encodeURIComponent;
  switch (t) {
    case 'telefone': return [['Telefone e ofício', `#/osint/telefone?n=${e(v)}`], ['WhatsApp', `https://wa.me/${v.slice(1)}`]];
    case 'email': return [['Contas vinculadas', `#/osint/contas?email=${e(v)}`], ['Provedor do e-mail', `#/digital/provedor?q=${e(v)}`]];
    case 'cnpj': return [['Dados na Receita (CNPJ.biz)', `https://cnpj.biz/${v}`], ['BrasilAPI', `https://brasilapi.com.br/api/cnpj/v1/${v}`]];
    case 'cpf': return [['Pesquisa OSINT (menções)', `https://www.google.com/search?q=${e('"' + v.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') + '"')}`]];
    case 'pixcc': { const p = exPix(v); return [...(p.chave && /@/.test(p.chave) ? [['Contas do e-mail', `#/osint/contas?email=${e(p.chave)}`]] : []), ...(p.chave && /^\+55/.test(p.chave) ? [['Telefone', `#/osint/telefone?n=${e(p.chave)}`]] : []), ...(p.url ? [['Provedor do PIX dinâmico', `#/digital/provedor?q=${e(p.url.split('/')[0])}`]] : [])]; }
    case 'cripto': return [['Analisar carteira', `#/digital/cripto?a=${e(v)}`]];
    case 'cnj': return [['Consultar (DataJud/tribunal)', `https://www.google.com/search?q=${e('"' + exFmt('cnj', v) + '"')}`]];
    case 'placa': return [['Sinesp Cidadão (situação)', 'https://www.gov.br/pt-br/apps/sinesp-cidadao']];
    case 'social': return [['Abrir perfil', v], ['Perfis com o mesmo usuário', `#/osint/usuario?u=${e((v.match(/(?:\.com|\.me)\/@?([^/?#]+)/) || [])[1] || '')}`]];
    case 'link': { const dom = v.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0]; return [['Análise do site', `#/digital/site?d=${e(dom)}`], ['Titular e provedor', `#/digital/provedor?q=${e(dom)}`]]; }
    case 'ip': return [['Titular e provedor', `#/digital/provedor?q=${e(v)}`]];
    case 'rastreio': return [['Rastrear nos Correios', `https://rastreamento.correios.com.br/app/index.php?objetos=${v}`]];
    case 'gps': return [['Ver no mapa', `https://www.google.com/maps?q=${v}`]];
    default: return [];
  }
}
function exFmt(t, v) { const d = EX_TIPOS.find((x) => x.id === t); return d?.fmt ? d.fmt(v) : v; }

/** Extrai: devolve Map tipo → Map valor → { n, ctx } */
function exExtrair(texto) {
  const res = new Map(), usados = [];
  const sobrepoe = (a, b) => usados.some(([x, y]) => a < y && b > x);
  for (const t of EX_TIPOS) {
    const m2 = new Map();
    for (const m of texto.matchAll(t.re)) {
      const ini = m.index, fim = ini + m[0].length;
      // o mesmo trecho não vira dois tipos (o PIX copia e cola contém e-mail, telefone, CNPJ…)
      if (['cpf', 'cnpj', 'telefone', 'cnj', 'placa', 'ip', 'link', 'email', 'pixaleatoria', 'rastreio', 'gps'].includes(t.id) && sobrepoe(ini, fim)) continue;
      const v = t.norm(m[0], m);
      if (!v) continue;
      if (['pixcc', 'boleto', 'cpf', 'cnpj', 'cnj', 'email', 'social', 'cripto'].includes(t.id)) usados.push([ini, fim]);
      const a = m2.get(v) || { n: 0, ctx: '' };
      a.n++;
      if (!a.ctx) a.ctx = texto.slice(Math.max(0, ini - 60), Math.min(texto.length, fim + 60)).replace(/\s+/g, ' ').trim();
      m2.set(v, a);
    }
    if (m2.size) res.set(t.id, m2);
  }
  return res;
}

function renderExtrator() {
  setTitle('Extrator de dados');
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Extrator de dados de texto</h1>
        <p>Cole uma conversa, um boletim ou um relato, ou abra um arquivo de texto: o PlantãoCheck separa telefones, e-mails, CPF e CNPJ válidos, PIX, boletos, placas, contas, links, IPs, carteiras cripto e outros dados, cada um com o atalho para a ferramenta certa.</p>
      </header>
      <section class="card"><div class="card-body">
        <div class="field"><label for="exTexto">Texto</label>
          <textarea id="exTexto" rows="9" spellcheck="false" placeholder="Cole aqui a conversa do WhatsApp, o histórico do B.O., o e-mail do golpe…">${esc(EX.texto)}</textarea></div>
        <label class="of-drop" for="exArquivo">${icon('upload')}<span><strong>Ou abrir arquivo</strong> (.txt da conversa exportada do WhatsApp, .csv, .json, .html, .eml)</span>
          <input type="file" id="exArquivo" multiple accept=".txt,.csv,.json,.html,.htm,.eml,.md,.log,.xml,text/*,application/json" /></label>
        <div class="osint-acoes"><button type="button" class="btn btn-primary" id="exBotao">${icon('search', 'sm')}Extrair dados</button>
          <button type="button" class="btn btn-secondary" id="exLimpar">${icon('trash-2', 'sm')}Limpar</button></div>
        <p class="list-sub">O texto é analisado só no seu aparelho; nada é enviado.</p>
      </div></section>
      <div id="exResultado"></div>
      <p class="list-sub" style="text-align:center">Padrões adaptados do <a href="https://github.com/osintbrazuca/osint-brazuca-regex" target="_blank" rel="noopener noreferrer">OSINT Brazuca Regex</a> (licença MIT).</p>
    </div>`);
  $('exBotao').addEventListener('click', () => { EX.texto = $('exTexto').value; EX.origem = 'texto colado'; exRodar(); });
  $('exLimpar').addEventListener('click', () => { EX.texto = ''; EX.res = null; $('exTexto').value = ''; $('exResultado').innerHTML = ''; });
  const inp = $('exArquivo');
  const abrir = async (files) => {
    const partes = [];
    for (const f of files) {
      if (f.size > 30 * 1048576) { showToast(`${f.name}: acima de 30 MB.`); continue; }
      let t = await f.text();
      if (/\.html?$/i.test(f.name)) t = new DOMParser().parseFromString(t, 'text/html').body?.innerText || t;
      partes.push(t);
    }
    if (!partes.length) return;
    EX.texto = partes.join('\n\n'); EX.origem = files.map((f) => f.name).join(', ');
    $('exTexto').value = EX.texto.length > 200000 ? EX.texto.slice(0, 200000) + '\n… (texto longo: a extração usa o arquivo inteiro)' : EX.texto;
    exRodar();
  };
  inp.addEventListener('change', () => { if (inp.files.length) abrir([...inp.files]); inp.value = ''; });
  ligarDrop(document.querySelector('.of-drop'), abrir);
  if (EX.res) exMostrar();
}

function exRodar() {
  if (!EX.texto.trim()) { showToast('Cole um texto ou abra um arquivo.'); return; }
  EX.res = exExtrair(EX.texto);
  exMostrar();
}

function exMostrar() {
  const el = $('exResultado'); if (!el) return;
  const total = [...EX.res.values()].reduce((a, m) => a + m.size, 0);
  if (!total) { el.innerHTML = `<div class="callout warn">${icon('info')}<span>Nenhum dado reconhecido no texto.</span></div>`; return; }
  el.innerHTML = `
    <section class="card">
      <div class="card-head"><div><h2>${total} dados encontrados</h2><p>${esc(EX.origem || 'texto colado')} · ${EX.texto.length.toLocaleString('pt-BR')} caracteres</p></div></div>
      <div class="card-body">
        <div class="copy-bar" style="margin-top:0">
          <button type="button" class="btn btn-primary btn-sm" id="exRel">${icon('printer', 'sm')}Relatório</button>
          <button type="button" class="btn btn-secondary btn-sm" id="exCsv">${icon('file-check', 'sm')}Baixar CSV</button>
          <button type="button" class="btn btn-secondary btn-sm" id="exCopiar">${icon('copy', 'sm')}Copiar lista</button>
        </div>
        ${EX_TIPOS.filter((t) => EX.res.has(t.id)).map((t) => {
          const itens = [...EX.res.get(t.id)].sort((a, b) => b[1].n - a[1].n);
          return `<h3 style="margin:1rem 0 .35rem;display:flex;align-items:center;gap:.4rem">${icon(t.icone, 'sm')}${esc(t.rotulo)} <span class="list-sub">(${itens.length})</span></h3>
          <div class="list">${itens.slice(0, 200).map(([v, a]) => {
            const info = t.info ? t.info(v) : '', acoes = exAcoes(t.id, v);
            return `<div class="list-item" style="align-items:flex-start"><div class="grow" style="min-width:0">
              <div class="list-title mono" style="word-break:break-all">${esc(exFmt(t.id, v))}${a.n > 1 ? ` <span class="list-sub">× ${a.n}</span>` : ''}</div>
              ${info ? `<div class="list-sub">${esc(info)}</div>` : ''}
              <div class="list-sub" style="word-break:break-word;opacity:.85">“…${esc(a.ctx)}…”</div>
              ${acoes.length ? `<div style="display:flex;flex-wrap:wrap;gap:.35rem;margin-top:.4rem">${acoes.map(([r, u]) => `<a class="btn btn-secondary btn-sm" href="${esc(u)}"${u.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(r)}${u.startsWith('#') ? '' : icon('external-link', 'sm')}</a>`).join('')}</div>` : ''}
            </div></div>`;
          }).join('')}</div>${itens.length > 200 ? `<p class="list-sub">Mostrando 200 de ${itens.length}; todos estão no CSV.</p>` : ''}`;
        }).join('')}
        <div class="callout" style="margin-top:1rem">${icon('info')}<span>CPF e CNPJ só aparecem quando os dígitos verificadores conferem. Telefones, placas e contas são reconhecidos pelo formato e podem trazer falsos positivos; confira no trecho mostrado.</span></div>
      </div>
    </section>`;
  $('exCsv').addEventListener('click', () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const linhas = [['tipo', 'valor', 'ocorrencias', 'detalhes', 'trecho'].map(q).join(';')];
    for (const t of EX_TIPOS) for (const [v, a] of EX.res.get(t.id) || []) linhas.push([t.rotulo, exFmt(t.id, v), a.n, t.info ? t.info(v) : '', a.ctx].map(q).join(';'));
    baixarTexto('dados-extraidos.csv', '\uFEFF' + linhas.join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
  });
  $('exCopiar').addEventListener('click', (e) => OF.copiarTexto(EX_TIPOS.filter((t) => EX.res.has(t.id)).map((t) => `${t.rotulo}:\n` + [...EX.res.get(t.id).keys()].map((v) => '  ' + exFmt(t.id, v) + (t.info && t.info(v) ? ` (${t.info(v)})` : '')).join('\n')).join('\n\n'), e.currentTarget));
  $('exRel').addEventListener('click', exRelatorio);
}

async function exRelatorio() {
  const td = 'border:1px solid #000;padding:3pt 5pt;font-size:9pt;vertical-align:top';
  const hash = await sha256Texto(EX.texto);
  const a = OF.assinatura();
  const corpo = `
    <p style="text-align:justify">Em ${esc(OF.dataHora(new Date()))}, foi analisado o texto abaixo identificado, com a finalidade de separar os dados de interesse à investigação (telefones, endereços eletrônicos, documentos, chaves PIX, boletos, contas, endereços de internet e outros), por reconhecimento automático de padrões feito no próprio navegador.</p>
    <table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt">
      <tr><td style="${td};width:28%"><strong>Origem</strong></td><td style="${td};word-break:break-all">${esc(EX.origem || 'texto colado')}</td></tr>
      <tr><td style="${td}"><strong>Tamanho</strong></td><td style="${td}">${EX.texto.length.toLocaleString('pt-BR')} caracteres</td></tr>
      <tr><td style="${td}"><strong>SHA-256 do texto analisado</strong></td><td style="${td};font-family:monospace;font-size:8pt;word-break:break-all">${hash}</td></tr>
    </table>
    ${EX_TIPOS.filter((t) => EX.res.has(t.id)).map((t) => `<p style="margin:8pt 0 3pt"><strong>${esc(t.rotulo)}</strong></p>
      <table style="border-collapse:collapse;width:100%">
        <tr><th style="${td};width:30%">Dado</th><th style="${td};width:8%">Vezes</th><th style="${td}">Detalhes e trecho</th></tr>
        ${[...EX.res.get(t.id)].map(([v, o]) => `<tr><td style="${td};word-break:break-all">${esc(exFmt(t.id, v))}</td><td style="${td}">${o.n}</td><td style="${td};word-break:break-word">${t.info && t.info(v) ? esc(t.info(v)) + '<br>' : ''}<em>“…${esc(o.ctx)}…”</em></td></tr>`).join('')}
      </table>`).join('')}
    <p style="text-align:justify;font-size:10pt;margin-top:10pt"><em>Notas: o reconhecimento é automático e por formato; CPF e CNPJ tiveram os dígitos verificadores conferidos e o PIX copia e cola teve o código de verificação (CRC) conferido. Os demais dados devem ser confirmados no trecho de origem. Padrões adaptados do projeto OSINT Brazuca Regex (licença MIT).</em></p>
    <div style="margin-top:28pt;text-align:center;page-break-inside:avoid">________________________________<br><strong>${esc(a.nome || '[nome]')}</strong><br>${esc(a.cargo || '[cargo]')}</div>`;
  OF.imprimir('Relatório de extração de dados de texto', corpo);
}
