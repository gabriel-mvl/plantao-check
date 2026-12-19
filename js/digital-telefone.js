/* ============================================================
   PLANTÃO CHECK — Telefone: análise do número e ofício à operadora
   Tudo no aparelho, exceto a consulta de DDD (BrasilAPI). O ofício
   requisita dados cadastrais com base nas leis que dispensam ordem
   judicial (Lei 12.850/13, art. 15; Lei 9.613/98, art. 17-B; CPP, art. 13-A).
   ============================================================ */

const TEL = { atual: null };

const TEL_OPERADORAS = ['Claro S.A.', 'Telefônica Brasil S.A. (Vivo)', 'TIM S.A.', 'Oi S.A.', 'Algar Telecom S.A.', 'Sercomtel S.A.', 'Brisanet', 'Outra (informar)'];

const TEL_FUNDAMENTOS = {
  orcrim: {
    rotulo: 'Organização criminosa (Lei 12.850/2013, art. 15)',
    texto: 'com fundamento no art. 15 da Lei nº 12.850/2013, que assegura ao delegado de polícia o acesso, independentemente de autorização judicial, aos dados cadastrais do investigado que informem exclusivamente a qualificação pessoal, a filiação e o endereço mantidos pelas empresas telefônicas, e no art. 17 da mesma lei, que impõe às concessionárias de telefonia o dever de manter tais registros à disposição das autoridades',
    prazo: '5 (cinco) dias',
  },
  lavagem: {
    rotulo: 'Lavagem de dinheiro (Lei 9.613/1998, art. 17-B)',
    texto: 'com fundamento no art. 17-B da Lei nº 9.613/1998, que assegura à autoridade policial o acesso, independentemente de autorização judicial, aos dados cadastrais do investigado que informem exclusivamente a qualificação pessoal, a filiação e o endereço mantidos pelas empresas telefônicas',
    prazo: '5 (cinco) dias',
  },
  art13a: {
    rotulo: 'Sequestro, cárcere privado, extorsão mediante sequestro, tráfico de pessoas e similares (CPP, art. 13-A)',
    texto: 'com fundamento no art. 13-A do Código de Processo Penal, aplicável à apuração dos crimes previstos nos arts. 148, 149, 149-A, 158, § 3º, e 159 do Código Penal e no art. 239 do Estatuto da Criança e do Adolescente, que autoriza o delegado de polícia a requisitar de empresas da iniciativa privada dados e informações cadastrais da vítima ou de suspeitos',
    prazo: '24 (vinte e quatro) horas',
  },
  geral: {
    rotulo: 'Demais crimes (Lei 12.830/2013, art. 2º, § 2º)',
    texto: 'com fundamento no art. 2º, § 2º, da Lei nº 12.830/2013, que confere ao delegado de polícia, durante a investigação criminal, a requisição de informações e dados que interessem à apuração dos fatos',
    prazo: '5 (cinco) dias',
  },
};

/** Analisa um número brasileiro. Devolve null se não houver dígitos suficientes. */
function telAnalisar(bruto) {
  let d = String(bruto || '').replace(/\D/g, '');
  const internacional = /^\s*(\+|00)/.test(bruto) && !/^(\+|00)\s*55/.test(bruto.trim());
  if (internacional) return d.length >= 8 ? { internacional: true, e164: '+' + d.replace(/^00/, ''), digitos: d } : null;
  if (/^(0800|0300|0500|0900)\d{6,7}$/.test(d)) return { especial: true, numero: d, tipo: 'Número não geográfico (0800/0300/0500/0900)', e164: null };
  if (/^(300|400)\d{5}$/.test(d)) return { especial: true, numero: d, tipo: 'Número de uso nacional (3003/4004…)', e164: null };
  d = d.replace(/^00?55(?=\d{10,11}$)/, '').replace(/^55(?=\d{10,11}$)/, '');
  d = d.replace(/^0(?:\d{2})?(?=\d{10,11}$)/, ''); // 0 + código de operadora (0 15 11 9...)
  if (!/^\d{10,11}$/.test(d)) return null;
  const ddd = d.slice(0, 2), num = d.slice(2);
  const celular = num.length === 9 && num[0] === '9';
  const fixo = num.length === 8 && /[2-5]/.test(num[0]);
  const tipo = celular ? 'Celular' : fixo ? 'Fixo' : num.length === 8 && /[6-9]/.test(num[0]) ? 'Celular sem o 9 inicial (formato antigo)' : 'Formato incomum';
  const fmt = num.length === 9 ? `${num.slice(0, 5)}-${num.slice(5)}` : `${num.slice(0, 4)}-${num.slice(4)}`;
  return { ddd, num, celular, fixo, tipo, nacional: `(${ddd}) ${fmt}`, e164: `+55${ddd}${num}`, digitos: `55${ddd}${num}` };
}

function renderTelefone() {
  setTitle('Telefone');
  const inicial = new URLSearchParams(location.hash.split('?')[1] || '').get('n') || '';
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Telefone</h1>
        <p>Analise um número (DDD, região, tipo de linha), abra as pesquisas em fontes abertas e gere o ofício de requisição de dados cadastrais à operadora.</p>
      </header>
      <section class="card">
        <form class="card-body" id="tlForm" novalidate>
          <div class="field"><label for="tlNumero">Número de telefone</label>
            <input type="tel" id="tlNumero" class="mono" autocomplete="off" inputmode="tel" placeholder="Ex.: (11) 91234-5678 ou +55 11 91234-5678" value="${esc(inicial)}" /></div>
          <div class="osint-acoes"><button type="submit" class="btn btn-primary">${icon('search', 'sm')}Analisar</button></div>
        </form>
      </section>
      <div id="tlResultado"></div>
    </div>`);
  $('tlForm').addEventListener('submit', (e) => { e.preventDefault(); telConsultar(); });
  if (inicial) telConsultar();
}

async function telConsultar() {
  const a = telAnalisar($('tlNumero').value);
  const out = $('tlResultado');
  if (!a) { out.innerHTML = `<div class="callout warn">${icon('triangle-alert')}<span>Número incompleto. Informe DDD e número (10 ou 11 dígitos), ou o número internacional com +.</span></div>`; return; }
  TEL.atual = a;
  if (a.especial) { out.innerHTML = `<section class="card"><div class="card-body">${linhasKV([['Número', `<span class="mono">${esc(a.numero)}</span>`], ['Tipo', esc(a.tipo)]])}<p class="list-sub" style="margin-top:.5rem">Números não geográficos pertencem a empresas; a titularidade pode ser consultada na Anatel ou requisitada à operadora que presta o serviço.</p></div></section>`; return; }
  if (a.internacional) {
    out.innerHTML = `<section class="card"><div class="card-body">${linhasKV([['Número', `<span class="mono">${esc(a.e164)}</span>`], ['Tipo', 'Internacional']])}
      <div class="osint-acoes"><a class="btn btn-secondary" href="https://wa.me/${esc(a.digitos)}" target="_blank" rel="noopener noreferrer">${icon('message-circle', 'sm')}Abrir no WhatsApp</a></div>
      <p class="list-sub" style="margin-top:.5rem">Para números estrangeiros, os dados cadastrais dependem de cooperação internacional (MLAT) ou de pedido à plataforma usada (WhatsApp, Telegram).</p></div></section>`;
    return;
  }
  out.innerHTML = telHtml(a, null);
  telLigar();
  try {
    const r = await fetch(`https://brasilapi.com.br/api/ddd/v1/${a.ddd}`, { signal: AbortSignal.timeout(12000) });
    const j = r.ok ? await r.json() : null;
    if (TEL.atual === a && $('tlResultado')) { $('tlRegiao').innerHTML = telRegiao(j); }
  } catch (e) { if ($('tlRegiao')) $('tlRegiao').innerHTML = '<span class="list-sub">Não foi possível consultar a região do DDD agora.</span>'; }
}

function telRegiao(j) {
  if (!j?.state) return '<span class="list-sub">DDD inexistente ou não encontrado.</span>';
  const minusc = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'd']);
  const cidades = (j.cities || []).map((c) => c.toLowerCase().replace(/[\p{L}']+/gu, (w, i) => (i > 0 && minusc.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))).sort((x, y) => x.localeCompare(y, 'pt'));
  return `<strong>${esc(j.state)}</strong> — ${cidades.length} municípios${cidades.length ? `<details style="margin-top:.35rem"><summary>Ver municípios</summary><p class="list-sub" style="line-height:1.6;margin-top:.35rem">${cidades.map(esc).join(', ')}</p></details>` : ''}`;
}

function telHtml(a) {
  const links = typeof osintLinks === 'function' ? osintLinks('telefone', a.digitos.slice(2)) : [];
  const ehWa = (l) => /wa\.me/.test(l.url);
  return `
    <section class="card">
      <div class="card-head"><div><h2 class="mono">${esc(a.nacional)}</h2><p>${esc(a.e164)}</p></div></div>
      <div class="card-body">
        ${linhasKV([
          ['Tipo de linha', esc(a.tipo)],
          ['DDD', `<span class="mono">${esc(a.ddd)}</span>`],
          ['Região', '<span id="tlRegiao" class="list-sub">Consultando…</span>'],
        ])}
        <div class="callout" style="margin-top:.75rem">${icon('info')}<span><strong>DDD não indica onde a pessoa está</strong>: só a área onde a linha foi habilitada. Com a portabilidade, o prefixo também não indica a operadora: confira a operadora atual na consulta da ABR Telecom.</span></div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><div><h2>Pesquisas</h2><p>Abrem em nova aba, fora do PlantãoCheck.</p></div></div>
      <div class="card-body"><div class="list">
        <a class="list-item" href="https://consultanumero.abrtelecom.com.br/consultanumero/consulta/consultaSituacaoAtualCtg" target="_blank" rel="noopener noreferrer"><div class="grow"><div class="list-title">Operadora atual e portabilidade (ABR Telecom)</div><div class="list-sub">Consulta oficial; pede captcha. Indica a operadora a quem enviar o ofício.</div></div>${icon('external-link', 'sm')}</a>
        <a class="list-item" href="https://www.consultaaparelhoimpedido.com.br/public-web/welcome" target="_blank" rel="noopener noreferrer"><div class="grow"><div class="list-title">Aparelho impedido (IMEI)</div><div class="list-sub">Situação do aparelho na base de bloqueio das operadoras</div></div>${icon('external-link', 'sm')}</a>
        ${links.map((l) => `<a class="list-item" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer"><div class="grow"><div class="list-title">${esc(l.nome)}</div>${ehWa(l) ? '<div class="list-sub">Mostra se há conta de WhatsApp; a foto e o recado aparecem só no aparelho, conforme a privacidade do usuário. Não avisa o titular.</div>' : ''}</div>${icon('external-link', 'sm')}</a>`).join('')}
        <a class="list-item" href="https://t.me/${esc(a.e164)}" target="_blank" rel="noopener noreferrer"><div class="grow"><div class="list-title">Telegram (abrir pelo número)</div><div class="list-sub">Só abre se o titular permitir ser encontrado pelo número</div></div>${icon('external-link', 'sm')}</a>
      </div></div>
    </section>
    <section class="card">
      <div class="card-head"><div><h2>Ofício de dados cadastrais à operadora</h2><p>Qualificação, filiação e endereço do titular, sem ordem judicial, nas hipóteses legais.</p></div></div>
      <div class="card-body">
        <div class="form-grid">
          <div class="field"><label for="tlOperadora">Operadora</label><select id="tlOperadora">${TEL_OPERADORAS.map((o) => `<option>${esc(o)}</option>`).join('')}</select></div>
          <div class="field"><label for="tlFund">Fundamento</label><select id="tlFund">${Object.entries(TEL_FUNDAMENTOS).map(([k, f]) => `<option value="${k}">${esc(f.rotulo)}</option>`).join('')}</select></div>
          <div class="field"><label for="tlProc">Procedimento</label><input type="text" id="tlProc" placeholder="Ex.: IP nº 123/2026 ou BO nº AB1234/2026" /></div>
          <div class="field"><label for="tlRef">Data de referência <span class="opt-tag">(se houver)</span></label><input type="date" id="tlRef" /></div>
        </div>
        <div class="field"><label for="tlFato">Fato apurado</label><input type="text" id="tlFato" placeholder="Ex.: estelionato praticado por meio de mensagens de WhatsApp" /></div>
        <label class="check-line"><input type="checkbox" id="tlHist" checked /> <span>Pedir também o histórico de titularidade da linha e a data de habilitação</span></label>
        <label class="check-line"><input type="checkbox" id="tlPres" /> <span>Pedir a preservação dos registros de ligações e de conexão (o fornecimento depende de ordem judicial)</span></label>
        <div class="callout warn" style="margin-top:.5rem">${icon('triangle-alert')}<span>Sem ordem judicial, a lei só alcança <strong>qualificação, filiação e endereço</strong>. Extratos de ligações, ERBs e conteúdo exigem representação ao juiz (Lei 9.296/96 e art. 22 do Marco Civil). Fora das hipóteses dos arts. 15, 17-B e 13-A, algumas operadoras exigem ordem judicial mesmo para cadastro.</span></div>
        <div id="tlOficio"></div>
      </div>
    </section>`;
}

function telLigar() {
  ['tlOperadora', 'tlFund', 'tlProc', 'tlRef', 'tlFato', 'tlHist', 'tlPres'].forEach((id) => $(id)?.addEventListener('input', telOficio));
  ['tlOperadora', 'tlFund', 'tlHist', 'tlPres'].forEach((id) => $(id)?.addEventListener('change', telOficio));
  telOficio();
}

function telTextoOficio() {
  const a = TEL.atual, u = profileUnit();
  const cidade = u?.mun || '[cidade]';
  const f = TEL_FUNDAMENTOS[$('tlFund').value];
  const op = $('tlOperadora').value.startsWith('Outra') ? '[operadora]' : $('tlOperadora').value;
  const proc = $('tlProc').value.trim() || '[procedimento nº ___]';
  const fato = $('tlFato').value.trim() || '[descrever o fato]';
  const ref = $('tlRef').value ? new Date($('tlRef').value + 'T12:00:00').toLocaleDateString('pt-BR') : '';
  const itens = [
    'nome completo, CPF ou CNPJ, data de nascimento e filiação do titular;',
    'endereço cadastral e endereço de instalação/cobrança;',
    'outros telefones e e-mails informados no cadastro;',
    ...($('tlHist').checked ? ['data de habilitação da linha, modalidade (pré-pago ou pós-pago) e histórico de titularidade, com as datas de cada alteração;'] : []),
  ];
  return `OFÍCIO Nº ____/${new Date().getFullYear()}
${u?.nome || '[unidade]'}

${cidade}, ${OF.extenso()}.

À ${op}
Setor de Atendimento a Autoridades / Ofícios Judiciais

Assunto: Requisição de dados cadastrais — ${proc}

Senhor(a) Responsável,

No interesse do ${proc}, que apura ${fato}, ${f.texto}, REQUISITO, no prazo de ${f.prazo}, os dados cadastrais do titular da linha telefônica ${a.nacional} (${a.e164})${ref ? `, na data de ${ref}` : ''}, a saber:

${itens.map((t, i) => `${String.fromCharCode(97 + i)}) ${i === itens.length - 1 ? t.replace(/;$/, '.') : t}`).join('\n')}
${$('tlPres').checked ? `
Requisito, ainda, a preservação dos registros de chamadas, mensagens e conexões de dados vinculados à linha, até ulterior deliberação judicial, ficando ciente esta autoridade de que o fornecimento desses registros depende de ordem judicial.
` : ''}
Caso a linha não pertença a essa operadora (portabilidade), solicito informar a operadora atual.

As informações são sigilosas e destinam-se exclusivamente à investigação criminal. A resposta deve ser encaminhada a esta unidade policial${u?.end ? ` (${u.end}${u.bairro ? ', ' + u.bairro : ''}, ${cidade}/SP)` : ''}.

Atenciosamente,

[Nome]
Delegado(a) de Polícia`;
}

function telOficio() {
  if (!TEL.atual || !$('tlOficio')) return;
  const ant = $('tlOfTexto');
  const texto = telTextoOficio();
  if (ant) { ant.value = texto; return; }
  $('tlOficio').innerHTML = `
    <textarea id="tlOfTexto" class="of-texto" rows="18" spellcheck="false" style="margin-top:.75rem">${esc(texto)}</textarea>
    <div class="copy-bar">
      <button type="button" class="btn btn-secondary btn-sm" data-of-copiar="tlOfTexto">${icon('copy', 'sm')}Copiar texto</button>
      <button type="button" class="btn btn-primary btn-sm" id="tlImprimir">${icon('printer', 'sm')}Imprimir / PDF</button>
    </div>
    <p class="list-sub">Revise os campos entre colchetes. Edições feitas no texto acima vão para a impressão; mudar as opções do formulário refaz o texto.</p>`;
  $('tlImprimir').addEventListener('click', () => {
    // O cabeçalho impresso já traz a unidade: o número do ofício vira o título.
    const t = $('tlOfTexto').value.trim();
    const m = t.match(/^(OF[IÍ]CIO[^\n]*)\n[^\n]*\n/i);
    const corpo = (m ? t.slice(m[0].length) : t).trim().split(/\n{2,}/).map((p) => `<p style="text-align:justify;margin:0 0 9pt;white-space:pre-line">${esc(p)}</p>`).join('');
    OF.imprimir(m ? m[1] : 'Ofício', corpo);
  });
}
