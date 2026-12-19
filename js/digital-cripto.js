/* ============================================================
   PLANTÃO CHECK — Carteira de criptomoeda
   Consulta pública (sem chave) de Bitcoin (Blockstream), TRON/USDT-TRC20
   (TronGrid) e Ethereum/USDT-ERC20 (Ethplorer): saldo, primeira e última
   movimentação e com quais carteiras a investigada mais trocou valores.
   Gera relatório e ofício à corretora (exchange).
   ============================================================ */

const CR = { res: null, consultando: false };

const CR_TOKENS_TRON = { TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: 'USDT', TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8: 'USDC' };
const CR_TOKENS_ETH = { '0xdac17f958d2ee523a2206206994597c13d831ec7': 'USDT', '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 'USDC', '0x6b175474e89094c44da98b954eedeac495271d0f': 'DAI' };
const CR_CORRETORAS = ['Binance', 'Mercado Bitcoin', 'Foxbit', 'NovaDAX', 'Bitso', 'Bitget', 'OKX', 'Bybit', 'KuCoin', 'Coinbase', 'Crypto.com', 'Outra (informar)'];

function criptoRede(a) {
  const s = String(a || '').trim();
  if (/^(bc1[ac-hj-np-z02-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(s)) return { id: 'btc', nome: 'Bitcoin (BTC)', moeda: 'BTC', explorador: `https://mempool.space/address/${s}` };
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(s)) return { id: 'tron', nome: 'TRON (TRX e USDT-TRC20)', moeda: 'TRX', explorador: `https://tronscan.org/#/address/${s}` };
  if (/^0x[a-fA-F0-9]{40}$/.test(s)) return { id: 'eth', nome: 'Ethereum (ETH e tokens ERC-20) — o mesmo endereço pode existir na BNB Chain e na Polygon', moeda: 'ETH', explorador: `https://etherscan.io/address/${s}` };
  return null;
}

const crNum = (v, casas = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const crData = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
async function crJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (r.status === 429) throw new Error('O serviço público limitou as consultas; tente de novo em um minuto.');
  if (!r.ok) throw new Error(`Serviço respondeu ${r.status}.`);
  return r.json();
}

/** Soma por contraparte: { endereco: { rec, env, n, prim, ult } } */
function crContrapartes(movs) {
  const m = new Map();
  for (const t of movs) {
    const c = m.get(t.outra) || { end: t.outra, rec: 0, env: 0, n: 0, prim: t.ts, ult: t.ts };
    if (t.dir === 'in') c.rec += t.valor; else c.env += t.valor;
    c.n++; c.prim = Math.min(c.prim, t.ts); c.ult = Math.max(c.ult, t.ts);
    m.set(t.outra, c);
  }
  return [...m.values()];
}

async function crBtc(a) {
  const [info, txs] = await Promise.all([crJson(`https://blockstream.info/api/address/${a}`), crJson(`https://blockstream.info/api/address/${a}/txs`)]);
  const cs = info.chain_stats, sat = 1e8;
  const movs = [];
  for (const tx of txs) {
    const entrou = tx.vout.filter((o) => o.scriptpubkey_address === a).reduce((s, o) => s + o.value, 0);
    const saiu = tx.vin.filter((i) => i.prevout?.scriptpubkey_address === a).reduce((s, i) => s + i.prevout.value, 0);
    const liq = (entrou - saiu) / sat, dir = liq >= 0 ? 'in' : 'out';
    const outras = dir === 'in' ? tx.vin.map((i) => i.prevout?.scriptpubkey_address) : tx.vout.map((o) => o.scriptpubkey_address);
    const outra = [...new Set(outras.filter((x) => x && x !== a))];
    movs.push({ ts: (tx.status.block_time || Date.now() / 1000) * 1000, dir, valor: Math.abs(liq), moeda: 'BTC', outra: outra[0] || '(várias)', outras: outra, tx: tx.txid, link: `https://mempool.space/tx/${tx.txid}` });
  }
  return {
    resumo: [
      ['Saldo', `${crNum((cs.funded_txo_sum - cs.spent_txo_sum) / sat, 8)} BTC`],
      ['Total recebido', `${crNum(cs.funded_txo_sum / sat, 8)} BTC`],
      ['Total enviado', `${crNum(cs.spent_txo_sum / sat, 8)} BTC`],
      ['Transações', String(cs.tx_count)],
      ...(info.mempool_stats?.tx_count ? [['Pendentes (não confirmadas)', String(info.mempool_stats.tx_count)]] : []),
    ],
    movs, nota: movs.length < cs.tx_count ? `Movimentações: as ${movs.length} mais recentes de ${cs.tx_count}.` : '',
  };
}

async function crTron(a) {
  const [conta, trc] = await Promise.all([
    crJson(`https://api.trongrid.io/v1/accounts/${a}`),
    crJson(`https://api.trongrid.io/v1/accounts/${a}/transactions/trc20?limit=200&only_confirmed=true`),
  ]);
  const c = conta.data?.[0];
  const saldos = [];
  for (const t of c?.trc20 || []) for (const [k, v] of Object.entries(t)) if (CR_TOKENS_TRON[k]) saldos.push([`Saldo ${CR_TOKENS_TRON[k]}`, `${crNum(+v / 1e6)} ${CR_TOKENS_TRON[k]}`]);
  const movs = (trc.data || []).filter((t) => CR_TOKENS_TRON[t.token_info?.address]).map((t) => {
    const dir = t.to === a ? 'in' : 'out';
    return { ts: t.block_timestamp, dir, valor: +t.value / 10 ** (t.token_info.decimals || 6), moeda: t.token_info.symbol, outra: dir === 'in' ? t.from : t.to, tx: t.transaction_id, link: `https://tronscan.org/#/transaction/${t.transaction_id}` };
  });
  return {
    resumo: [
      ...(c ? [] : [['Situação', 'Conta não ativada na rede (nunca recebeu TRX) ou endereço sem histórico']]),
      ...saldos,
      ['Saldo TRX', `${crNum((c?.balance || 0) / 1e6)} TRX`],
      ['Conta criada em', crData(c?.create_time)],
      ['Última operação', crData(c?.latest_opration_time)],
    ],
    movs, nota: movs.length >= 200 ? 'Movimentações: as 200 transferências de stablecoin mais recentes.' : '',
  };
}

async function crEth(a) {
  const k = 'apiKey=freekey';
  const [info, hist] = await Promise.all([
    crJson(`https://api.ethplorer.io/getAddressInfo/${a}?${k}`),
    crJson(`https://api.ethplorer.io/getAddressHistory/${a}?${k}&type=transfer&limit=100`),
  ]);
  const saldos = (info.tokens || []).filter((t) => CR_TOKENS_ETH[t.tokenInfo?.address?.toLowerCase()]).map((t) => [`Saldo ${CR_TOKENS_ETH[t.tokenInfo.address.toLowerCase()]}`, `${crNum(t.balance / 10 ** +t.tokenInfo.decimals)} ${CR_TOKENS_ETH[t.tokenInfo.address.toLowerCase()]}`]);
  const al = a.toLowerCase();
  const movs = (hist.operations || []).filter((o) => CR_TOKENS_ETH[o.tokenInfo?.address?.toLowerCase()]).map((o) => {
    const dir = o.to?.toLowerCase() === al ? 'in' : 'out';
    return { ts: o.timestamp * 1000, dir, valor: +o.value / 10 ** +o.tokenInfo.decimals, moeda: CR_TOKENS_ETH[o.tokenInfo.address.toLowerCase()], outra: dir === 'in' ? o.from : o.to, tx: o.transactionHash, link: `https://etherscan.io/tx/${o.transactionHash}` };
  });
  return {
    resumo: [
      ['Saldo ETH', `${crNum(info.ETH?.balance || 0, 6)} ETH`],
      ...saldos,
      ...(info.contractInfo ? [['Tipo', 'Contrato inteligente (não é carteira comum)']] : []),
    ],
    movs, nota: 'Movimentações: até 100 transferências recentes de USDT, USDC e DAI. Envios em ETH e outros tokens estão no Etherscan.',
  };
}

function renderCripto() {
  setTitle('Carteira de criptomoeda');
  const inicial = new URLSearchParams(location.hash.split('?')[1] || '').get('a') || '';
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Carteira de criptomoeda</h1>
        <p>Saldo, movimentações e as carteiras com que o endereço mais trocou valores, em Bitcoin, TRON (USDT-TRC20) e Ethereum (USDT-ERC20). Gera relatório e ofício à corretora.</p>
      </header>
      <section class="card"><form class="card-body" id="crForm" novalidate>
        <div class="field"><label for="crEndereco">Endereço da carteira</label>
          <input type="text" id="crEndereco" class="mono" autocomplete="off" spellcheck="false" placeholder="bc1…, 1…, 3… (BTC) · T… (TRON/USDT) · 0x… (Ethereum)" value="${esc(inicial)}" /></div>
        <div class="osint-acoes"><button type="submit" class="btn btn-primary" id="crBotao">${icon('search', 'sm')}Consultar</button></div>
        <p class="list-sub">Consulta pública aos registros da própria rede (blockchain), feita do seu navegador. O titular não é avisado.</p>
      </form></section>
      <div id="crResultado"></div>
    </div>`);
  $('crForm').addEventListener('submit', (e) => { e.preventDefault(); crConsultar(); });
  if (inicial) crConsultar();
  else if (CR.res) crMostrar();
}

async function crConsultar() {
  const a = $('crEndereco').value.trim(), rede = criptoRede(a), out = $('crResultado');
  if (!rede) { out.innerHTML = `<div class="callout warn">${icon('triangle-alert')}<span>Endereço não reconhecido. Aceita Bitcoin (bc1…, 1…, 3…), TRON (T…, 34 caracteres) e Ethereum/BNB/Polygon (0x…, 42 caracteres).</span></div>`; return; }
  if (CR.consultando) return;
  CR.consultando = true;
  $('crBotao').disabled = true;
  out.innerHTML = `<div class="callout">${icon('loader-circle', 'sm spin')}<span>Consultando a rede ${esc(rede.nome.split(' (')[0])}…</span></div>`;
  try {
    const d = await ({ btc: crBtc, tron: crTron, eth: crEth })[rede.id](a);
    CR.res = { endereco: a, rede, quando: new Date(), ...d, contrapartes: crContrapartes(d.movs) };
    crMostrar();
  } catch (e) {
    out.innerHTML = `<div class="callout danger">${icon('triangle-alert')}<span>${esc(e.message || 'Falha na consulta.')} Consulte direto no <a href="${esc(rede.explorador)}" target="_blank" rel="noopener noreferrer">explorador da rede</a>.</span></div>`;
  } finally { CR.consultando = false; if ($('crBotao')) $('crBotao').disabled = false; }
}

function crCurto(e) { return e.length > 20 ? e.slice(0, 8) + '…' + e.slice(-6) : e; }

function crMostrar() {
  const r = CR.res, out = $('crResultado'); if (!out || !r) return;
  const movs = [...r.movs].sort((a, b) => b.ts - a.ts);
  const prim = movs.length ? movs[movs.length - 1].ts : null, ult = movs.length ? movs[0].ts : null;
  const top = (dir) => r.contrapartes.filter((c) => (dir === 'in' ? c.rec : c.env) > 0).sort((a, b) => (dir === 'in' ? b.rec - a.rec : b.env - a.env)).slice(0, 10);
  const moeda = movs[0]?.moeda || r.rede.moeda;
  const linhaContra = (c, dir) => `<div class="list-item"><div class="grow" style="min-width:0">
      <div class="list-title mono" style="word-break:break-all">${esc(c.end)}</div>
      <div class="list-sub">${dir === 'in' ? 'Enviou' : 'Recebeu'} ${crNum(dir === 'in' ? c.rec : c.env, moeda === 'BTC' ? 8 : 2)} ${esc(moeda)} em ${c.n} transferência(s) · ${crData(c.prim)} a ${crData(c.ult)}</div>
      <div style="display:flex;gap:.35rem;flex-wrap:wrap;margin-top:.35rem">
        <a class="btn btn-secondary btn-sm" href="#/digital/cripto?a=${encodeURIComponent(c.end)}">Analisar esta carteira</a>
        <a class="btn btn-secondary btn-sm" href="https://platform.arkhamintelligence.com/explorer/address/${encodeURIComponent(c.end)}" target="_blank" rel="noopener noreferrer">Identificar (Arkham)${icon('external-link', 'sm')}</a>
      </div></div></div>`;
  out.innerHTML = `
    <section class="card">
      <div class="card-head"><div><h2 class="mono" style="word-break:break-all">${esc(r.endereco)}</h2><p>${esc(r.rede.nome)}</p></div></div>
      <div class="card-body">
        ${linhasKV([...r.resumo.map(([k, v]) => [esc(k), esc(v)]), ['Movimentação analisada', movs.length ? `${crData(prim)} a ${crData(ult)} (${movs.length})` : 'nenhuma'], ['Consulta', esc(crData(r.quando.getTime()))]])}
        ${r.nota ? `<p class="list-sub" style="margin-top:.5rem">${esc(r.nota)}</p>` : ''}
        <div class="copy-bar">
          <button type="button" class="btn btn-primary btn-sm" id="crRel">${icon('printer', 'sm')}Relatório</button>
          <a class="btn btn-secondary btn-sm" href="${esc(r.rede.explorador)}" target="_blank" rel="noopener noreferrer">Explorador da rede${icon('external-link', 'sm')}</a>
          <a class="btn btn-secondary btn-sm" href="https://platform.arkhamintelligence.com/explorer/address/${encodeURIComponent(r.endereco)}" target="_blank" rel="noopener noreferrer">Arkham (rótulos)${icon('external-link', 'sm')}</a>
          <a class="btn btn-secondary btn-sm" href="https://www.chainabuse.com/address/${encodeURIComponent(r.endereco)}" target="_blank" rel="noopener noreferrer">Chainabuse (denúncias)${icon('external-link', 'sm')}</a>
        </div>
        <div class="callout" style="margin-top:.75rem">${icon('info')}<span><strong>Para chegar ao titular:</strong> siga o dinheiro até uma carteira de corretora (exchange). O explorador da rede e o Arkham costumam mostrar o rótulo (ex.: “Binance Hot Wallet”, “Binance Deposit”). A corretora identifica quem é o dono do endereço de depósito e tem o cadastro (KYC), os IPs de acesso e as contas bancárias usadas.</span></div>
      </div>
    </section>
    ${movs.length ? `
    <section class="card"><div class="card-head"><div><h2>De quem recebeu</h2><p>Carteiras que mais enviaram valores para este endereço.</p></div></div>
      <div class="card-body"><div class="list">${top('in').map((c) => linhaContra(c, 'in')).join('') || '<p class="list-sub">Nenhum recebimento no período.</p>'}</div></div></section>
    <section class="card"><div class="card-head"><div><h2>Para quem enviou</h2><p>Destinos do dinheiro — o passo seguinte do rastreio.</p></div></div>
      <div class="card-body"><div class="list">${top('out').map((c) => linhaContra(c, 'out')).join('') || '<p class="list-sub">Nenhum envio no período.</p>'}</div></div></section>
    <section class="card"><div class="card-head"><div><h2>Movimentações</h2><p>Mais recentes primeiro.</p></div></div>
      <div class="card-body"><details><summary>Ver ${movs.length} movimentações</summary>
        <div class="list" style="margin-top:.5rem">${movs.map((t) => `<a class="list-item" href="${esc(t.link)}" target="_blank" rel="noopener noreferrer"><div class="grow" style="min-width:0">
          <div class="list-title">${t.dir === 'in' ? '⬇ Recebeu' : '⬆ Enviou'} ${crNum(t.valor, t.moeda === 'BTC' ? 8 : 2)} ${esc(t.moeda)} <span class="list-sub">· ${crData(t.ts)}</span></div>
          <div class="list-sub mono" style="word-break:break-all">${t.dir === 'in' ? 'de' : 'para'} ${esc(t.outra)}</div></div>${icon('external-link', 'sm')}</a>`).join('')}</div></details></div></section>` : ''}
    <section class="card">
      <div class="card-head"><div><h2>Ofício à corretora</h2><p>Para o endereço de depósito identificado como da corretora.</p></div></div>
      <div class="card-body">
        <div class="form-grid">
          <div class="field"><label for="crCorretora">Corretora</label><select id="crCorretora">${CR_CORRETORAS.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
          <div class="field"><label for="crProc">Procedimento</label><input type="text" id="crProc" placeholder="Ex.: IP nº 123/2026" /></div>
        </div>
        <div class="field"><label for="crFato">Fato apurado</label><input type="text" id="crFato" placeholder="Ex.: estelionato com pagamento em USDT" /></div>
        <div class="field"><label for="crEnd">Endereço(s) de depósito</label><input type="text" id="crEnd" class="mono" value="${esc(r.endereco)}" /></div>
        <div class="callout warn" style="margin-top:.25rem">${icon('triangle-alert')}<span>Sem ordem judicial, o ofício pede só <strong>dados cadastrais</strong> e a <strong>preservação</strong> dos registros. Extratos, IPs de acesso, contas bancárias vinculadas e <strong>bloqueio de saldo</strong> dependem de decisão judicial (LC 105/2001). Binance, OKX, Bybit e outras recebem pedidos pelo portal de autoridades (Kodex); a Binance atende em <span class="mono">binance.com/pt-BR/support/law-enforcement</span>.</span></div>
        <div id="crOficio"></div>
      </div>
    </section>`;
  $('crRel').addEventListener('click', crRelatorio);
  ['crCorretora', 'crProc', 'crFato', 'crEnd'].forEach((id) => { $(id).addEventListener('input', crOficio); $(id).addEventListener('change', crOficio); });
  crOficio();
}

function crTextoOficio() {
  const u = profileUnit(), cidade = u?.mun || '[cidade]';
  const cor = $('crCorretora').value.startsWith('Outra') ? '[corretora]' : $('crCorretora').value;
  const proc = $('crProc').value.trim() || '[procedimento nº ___]', fato = $('crFato').value.trim() || '[descrever o fato]';
  const ends = $('crEnd').value.split(/[\s,;]+/).filter(Boolean);
  return `OFÍCIO Nº ____/${new Date().getFullYear()}
${u?.nome || '[unidade]'}

${cidade}, ${OF.extenso()}.

À ${cor}
Departamento Jurídico / Atendimento a Autoridades (Law Enforcement)

Assunto: Requisição de dados cadastrais e preservação de registros — ${proc}

Senhor(a) Responsável,

No interesse do ${proc}, que apura ${fato}, com fundamento no art. 2º, § 2º, da Lei nº 12.830/2013, no art. 15 da Lei nº 12.850/2013 e no art. 17-B da Lei nº 9.613/1998, e considerando a sujeição das prestadoras de serviços de ativos virtuais à Lei nº 14.478/2022, REQUISITO, no prazo de 5 (cinco) dias, os dados cadastrais (qualificação pessoal, filiação e endereço, número de documento e e-mail e telefone cadastrados) do(s) titular(es) da(s) conta(s) vinculada(s) ao(s) seguinte(s) endereço(s) de depósito em criptoativo:

${ends.map((e, i) => `${i + 1}) ${e} — rede ${criptoRede(e)?.nome.split(' (')[0] || '[rede]'}`).join('\n')}

Requisito, ainda, a PRESERVAÇÃO, até ulterior deliberação judicial, de todos os registros e informações relativos à(s) conta(s) — histórico de transações, depósitos e saques em moeda corrente e em criptoativos, contas bancárias e chaves PIX vinculadas, registros de acesso (IP, data, hora e fuso, porta lógica) e documentos apresentados na verificação de identidade —, ficando ciente esta autoridade de que o fornecimento desses dados e eventual bloqueio de saldo dependem de ordem judicial, que será oportunamente representada.

As informações são sigilosas e destinam-se exclusivamente à investigação criminal. A resposta deve ser encaminhada a esta unidade policial${u?.end ? ` (${u.end}${u.bairro ? ', ' + u.bairro : ''}, ${cidade}/SP)` : ''}.

Atenciosamente,

[Nome]
Delegado(a) de Polícia`;
}

function crOficio() {
  if (!$('crOficio')) return;
  const t = crTextoOficio();
  if ($('crOfTexto')) { $('crOfTexto').value = t; return; }
  $('crOficio').innerHTML = `
    <textarea id="crOfTexto" class="of-texto" rows="16" spellcheck="false" style="margin-top:.75rem">${esc(t)}</textarea>
    <div class="copy-bar">
      <button type="button" class="btn btn-secondary btn-sm" data-of-copiar="crOfTexto">${icon('copy', 'sm')}Copiar texto</button>
      <button type="button" class="btn btn-primary btn-sm" id="crImprimir">${icon('printer', 'sm')}Imprimir / PDF</button>
    </div>`;
  $('crImprimir').addEventListener('click', () => {
    const tx = $('crOfTexto').value.trim(), m = tx.match(/^(OF[IÍ]CIO[^\n]*)\n[^\n]*\n/i);
    const corpo = (m ? tx.slice(m[0].length) : tx).trim().split(/\n{2,}/).map((p) => `<p style="text-align:justify;margin:0 0 9pt;white-space:pre-line">${esc(p)}</p>`).join('');
    OF.imprimir(m ? m[1] : 'Ofício', corpo);
  });
}

function crRelatorio() {
  const r = CR.res, a = OF.assinatura();
  const td = 'border:1px solid #000;padding:3pt 5pt;font-size:9pt;vertical-align:top';
  const movs = [...r.movs].sort((x, y) => y.ts - x.ts);
  const casas = (m) => (m === 'BTC' ? 8 : 2);
  const tab = (dir) => r.contrapartes.filter((c) => (dir === 'in' ? c.rec : c.env) > 0).sort((x, y) => (dir === 'in' ? y.rec - x.rec : y.env - x.env)).slice(0, 20);
  const moeda = movs[0]?.moeda || r.rede.moeda;
  const tabContra = (dir) => { const l = tab(dir); return l.length ? `<table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt"><tr><th style="${td}">Carteira</th><th style="${td}">Valor (${esc(moeda)})</th><th style="${td}">Vezes</th><th style="${td}">Período</th></tr>
      ${l.map((c) => `<tr><td style="${td};font-family:monospace;font-size:8pt;word-break:break-all">${esc(c.end)}</td><td style="${td}">${crNum(dir === 'in' ? c.rec : c.env, casas(moeda))}</td><td style="${td}">${c.n}</td><td style="${td}">${crData(c.prim)} a ${crData(c.ult)}</td></tr>`).join('')}</table>` : '<p>Nenhuma no período analisado.</p>'; };
  const corpo = `
    <p style="text-align:justify">Em ${esc(crData(r.quando.getTime()))}, foram consultados os registros públicos da rede ${esc(r.rede.nome.split(' (')[0])} (blockchain) relativos ao endereço abaixo, com o resultado a seguir.</p>
    <table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt">
      <tr><td style="${td};width:30%"><strong>Endereço</strong></td><td style="${td};font-family:monospace;word-break:break-all">${esc(r.endereco)}</td></tr>
      <tr><td style="${td}"><strong>Rede</strong></td><td style="${td}">${esc(r.rede.nome)}</td></tr>
      ${r.resumo.map(([k, v]) => `<tr><td style="${td}"><strong>${esc(k)}</strong></td><td style="${td}">${esc(v)}</td></tr>`).join('')}
      <tr><td style="${td}"><strong>Fonte</strong></td><td style="${td}">${esc({ btc: 'Blockstream Esplora (blockstream.info)', tron: 'TronGrid (api.trongrid.io)', eth: 'Ethplorer (api.ethplorer.io)' }[r.rede.id])}; conferível em ${esc(r.rede.explorador)}</td></tr>
    </table>
    ${r.nota ? `<p style="font-size:10pt">${esc(r.nota)}</p>` : ''}
    <p><strong>1. Carteiras que enviaram valores ao endereço</strong></p>${tabContra('in')}
    <p><strong>2. Carteiras que receberam valores do endereço</strong></p>${tabContra('out')}
    <p><strong>3. Movimentações analisadas (${movs.length})</strong></p>
    ${movs.length ? `<table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt"><tr><th style="${td}">Data e hora (Brasília)</th><th style="${td}">Sentido</th><th style="${td}">Valor</th><th style="${td}">Outra carteira</th><th style="${td}">Transação</th></tr>
      ${movs.map((t) => `<tr><td style="${td};white-space:nowrap">${crData(t.ts)}</td><td style="${td}">${t.dir === 'in' ? 'Entrada' : 'Saída'}</td><td style="${td};white-space:nowrap">${crNum(t.valor, casas(t.moeda))} ${esc(t.moeda)}</td><td style="${td};font-family:monospace;font-size:7.5pt;word-break:break-all">${esc(t.outra)}</td><td style="${td};font-family:monospace;font-size:7pt;word-break:break-all">${esc(t.tx)}</td></tr>`).join('')}</table>` : '<p>Nenhuma.</p>'}
    <p style="text-align:justify;font-size:10pt"><em>Notas: os registros da blockchain são públicos e permanentes, e podem ser conferidos a qualquer tempo pelo identificador da transação. Endereço de carteira não identifica o titular; a identificação depende de requisição à corretora em que o valor foi depositado ou sacado. Valores em stablecoins (USDT, USDC) equivalem aproximadamente a dólares americanos.</em></p>
    <div style="margin-top:28pt;text-align:center;page-break-inside:avoid">________________________________<br><strong>${esc(a.nome || '[nome]')}</strong><br>${esc(a.cargo || '[cargo]')}</div>`;
  OF.imprimir('Relatório de análise de carteira de criptomoeda', corpo);
}
