/* ============================================================
   PLANTÃO CHECK — Contas vinculadas a e-mail
   A consulta roda no servidor (função contas-email), com o motor de
   verificação do MailAccess (MIT, Katriel Moses) portado para o
   PlantãoCheck. O progresso chega em tempo real (NDJSON).
   ============================================================ */

const CONTAS = { res: null, consultando: false };

/** Chama a função contas-email (e-mail ou usuário) e repassa cada evento NDJSON; devolve o resultado final. */
async function osintServidor(corpo, aoEvento) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('Sessão expirada. Entre novamente.');
  const r = await fetch(`${SUPABASE_URL}/functions/v1/contas-email`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  if (!r.ok || !r.body) {
    let msg = r.status === 404 ? 'A função contas-email ainda não foi implantada no servidor.' : `O servidor respondeu HTTP ${r.status}.`;
    try { const j = await r.json(); if (j?.erro) msg = j.erro; } catch (e) { /* mantém */ }
    throw new Error(msg);
  }
  const leitor = r.body.getReader(), dec = new TextDecoder();
  let buf = '', fim = null;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const linha = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!linha) continue;
      const ev = JSON.parse(linha);
      if (ev.tipo === 'erro') throw new Error(ev.erro);
      if (ev.tipo === 'fim') fim = ev.resultado; else aoEvento(ev);
    }
  }
  if (!fim) throw new Error('A consulta foi interrompida antes do fim. Tente de novo.');
  return fim;
}

const CONTAS_CATEGORIAS = {
  forum: 'Fórum', social_media: 'Rede social', shopping: 'Compras', dev: 'Programação', programing: 'Programação', learning: 'Educação',
  crm: 'Negócios / CRM', entertainment: 'Entretenimento', music: 'Música', sport: 'Esporte', other: 'Outros', software: 'Software',
  news: 'Notícias', adult: 'Conteúdo adulto', porn: 'Conteúdo adulto', creator: 'Criadores de conteúdo', health: 'Saúde', medical: 'Saúde',
  medias: 'Mídia', cms: 'Sites e blogs', dating: 'Relacionamento', fitness: 'Esporte', jobs: 'Empregos', mails: 'E-mail', community: 'Comunidade',
  gaming: 'Jogos', travel: 'Viagem', products: 'Produtos', hosting: 'Hospedagem', productivity: 'Produtividade', crowfunding: 'Financiamento coletivo',
  osint: 'OSINT', real_estate: 'Imóveis', company: 'Empresa',
};
const CONTAS_FLUXOS = { register: 'tela de cadastro', login: 'tela de entrada', other: 'consulta pública' };
const CONTAS_CAMPOS = {
  name: 'Nome', display_name: 'Nome exibido', username: 'Usuário', phone_hint: 'Telefone (parcial)', email_recovery: 'E-mail de recuperação',
  avatar: 'Foto', streak: 'Sequência', user_id: 'ID do usuário', entity_type: 'Tipo de conta', account_locked: 'Conta bloqueada',
  server_location: 'Servidor', is_passwordless: 'Sem senha', has_mandatory_sso: 'Login corporativo obrigatório',
};

function contasCategoria(c) { return CONTAS_CATEGORIAS[c] || 'Outros'; }
function contasValor(v) { return v === 'true' ? 'sim' : v === 'false' ? 'não' : v; }

function renderContas() {
  setTitle('Contas vinculadas a e-mail');
  const inicial = new URLSearchParams(location.hash.split('?')[1] || '').get('email') || '';
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Contas vinculadas a e-mail</h1>
        <p>Descubra em quais sites e aplicativos um e-mail tem cadastro, se aparece em vazamentos de dados e se o computador do titular já foi infectado por programa ladrão de senhas.</p>
      </header>
      <section class="card">
        <form class="card-body" id="ctForm" novalidate>
          <div class="field"><label for="ctEmail">E-mail</label>
            <input type="email" id="ctEmail" class="mono" autocomplete="off" spellcheck="false" inputmode="email" placeholder="nome@provedor.com" value="${esc(inicial)}" /></div>
          <div class="osint-acoes">
            <button type="submit" class="btn btn-primary" id="ctBotao">${icon('search', 'sm')}Verificar</button>
            <span class="list-sub">Leva cerca de 20 segundos.</span>
          </div>
          <div class="callout" style="margin-top:1rem">${icon('info')}<span>A consulta sai do servidor do PlantãoCheck, como um visitante sem login, nas telas públicas de cadastro e de entrada de cerca de 200 sites. <strong>O titular não recebe aviso</strong>: nenhuma verificação envia e-mail ou código. Os sites consultados e os serviços de vazamento recebem o e-mail pesquisado.</span></div>
        </form>
      </section>
      <div id="ctProgresso"></div>
      <div id="ctResultado"></div>
      <section class="section">
        <p class="list-sub">
          Motor de verificação portado do <a href="https://github.com/KatrielMoses/MailAccess" target="_blank" rel="noopener noreferrer">MailAccess</a>, de Katriel Moses (licença MIT), adaptado ao PlantãoCheck. Vazamentos: XposedOrNot. Infostealer: Hudson Rock. Perfis: Gravatar, GitHub e keys.openpgp.org.
        </p>
      </section>
    </div>`);

  $('ctForm').addEventListener('submit', (e) => { e.preventDefault(); contasConsultar(); });
  $('ctResultado').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ct]');
    if (!b) return;
    if (b.dataset.ct === 'pdf') contasRelatorio();
    else if (b.dataset.ct === 'copiar') OF.copiarTexto(contasResumoTexto(), b);
  });
  if (CONTAS.res && (!inicial || CONTAS.res.email === inicial)) {
    $('ctEmail').value = CONTAS.res.email;
    contasMostrar(CONTAS.res, true);
  } else if (inicial) contasConsultar();
}

async function contasConsultar() {
  const email = $('ctEmail').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast('Informe um e-mail válido.'); $('ctEmail').focus(); return; }
  if (CONTAS.consultando) return;
  CONTAS.consultando = true; CONTAS.res = null;
  const botao = $('ctBotao');
  botao.disabled = true; botao.innerHTML = `${icon('loader-circle', 'sm spin')}Verificando…`;
  $('ctResultado').innerHTML = '';
  const vivo = { total: 0, feitos: 0, enc: [], nao: 0, inc: 0, achados: [] };
  const desenhar = () => {
    const pct = vivo.total ? Math.round((vivo.feitos / vivo.total) * 100) : 0;
    const el = $('ctProgresso');
    if (!el) return;
    el.innerHTML = `
      <section class="card"><div class="card-body">
        <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
        <p class="list-sub" style="margin-top:.5rem">${vivo.feitos} de ${vivo.total || '…'} sites verificados · <strong>${vivo.enc.length}</strong> com cadastro · ${vivo.nao} sem cadastro · ${vivo.inc} sem resposta conclusiva${vivo.achados.length ? ` · ${vivo.achados.length} ${vivo.achados.length === 1 ? 'achado' : 'achados'} em perfis e vazamentos` : ''}</p>
        ${vivo.enc.length ? `<p class="list-sub" style="margin-top:.35rem">${vivo.enc.slice(-8).map((d) => `<span class="pill ok">${esc(d)}</span>`).join(' ')}</p>` : ''}
      </div></section>`;
  };
  desenhar();
  try {
    const fim = await osintServidor({ email }, (ev) => {
      if (ev.tipo === 'inicio') vivo.total = ev.total;
      else if (ev.tipo === 'site') {
        vivo.feitos = ev.feitos;
        if (ev.site.veredito === 'encontrado') vivo.enc.push(ev.site.dominio);
        else if (ev.site.veredito === 'nao') vivo.nao++;
        else vivo.inc++;
      } else if (ev.tipo === 'achado') vivo.achados.push(ev.achado);
      desenhar();
    });
    if (!fim) throw new Error('A consulta foi interrompida antes do fim. Tente de novo.');
    CONTAS.res = fim;
    if ($('ctProgresso')) { $('ctProgresso').innerHTML = ''; contasMostrar(fim); }
  } catch (err) {
    if (err.name !== 'AbortError' && $('ctProgresso')) $('ctProgresso').innerHTML = `<div class="callout danger">${icon('triangle-alert')}<span>${esc(err.message || 'Falha na consulta.')}</span></div>`;
  } finally {
    CONTAS.consultando = false;
    const b = $('ctBotao');
    if (b) { b.disabled = false; b.innerHTML = `${icon('search', 'sm')}Verificar`; }
  }
}

function contasGrupos(res) {
  const g = { encontrado: [], nao: [], inconclusivo: [] };
  for (const s of res.sites) (g[s.veredito] || g.inconclusivo).push(s);
  return g;
}

function contasMostrar(res) {
  const g = contasGrupos(res), d = res.dominio;
  const porCat = {};
  for (const s of g.encontrado) (porCat[contasCategoria(s.categoria)] ||= []).push(s);
  const cats = Object.keys(porCat).sort((a, b) => porCat[b].length - porCat[a].length || a.localeCompare(b));
  const alertas = res.achados.filter((a) => a.grau === 'alerta'), perfis = res.achados.filter((a) => a.grau !== 'alerta');
  const linkSeguro = (u) => (/^https?:\/\//i.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>` : esc(u));
  const valor = (k, v) => (/^https?:\/\//i.test(v) ? linkSeguro(v) : esc(v));
  const achadoCard = (a) => `
    <section class="card">
      <div class="card-head"><div><h2>${esc(a.titulo)}</h2>${a.url ? `<p>${linkSeguro(a.url)}</p>` : ''}</div>
        <span class="pill ${a.grau === 'alerta' ? '' : 'ok'}">${a.grau === 'alerta' ? 'atenção' : 'confirmado'}</span></div>
      <div class="card-body">
        ${linhasKV(a.itens.map(([k, v]) => [k, valor(k, v)]))}
        ${a.lista?.length ? contasListaHtml(a.lista, a.modulo === 'xposedornot') : ''}
        ${a.modulo === 'hudsonrock' ? `<div class="callout warn" style="margin-top:.75rem">${icon('triangle-alert')}<span>O titular (ou alguém que usa o mesmo computador) teve senhas e cookies roubados por programa malicioso. Contas podem estar sob controle de terceiros: considere isso ao atribuir autoria de acessos.</span></div>` : ''}
      </div>
    </section>`;

  $('ctResultado').innerHTML = `
    <section class="card">
      <div class="card-head"><div><h2 style="word-break:break-all">${esc(res.email)}</h2><p>Consulta em ${esc(OF.dataHora(new Date(res.fim)))}</p></div></div>
      <div class="card-body">
        ${linhasKV([
          ['Cadastros encontrados', `<strong>${g.encontrado.length}</strong> de ${res.sites.length} sites verificados`],
          ['Sem cadastro', String(g.nao.length)],
          ['Sem resposta conclusiva', `${g.inconclusivo.length} <span class="list-sub">(site bloqueou, mudou ou não diferencia e-mails)</span>`],
          ['Provedor do e-mail', d ? esc(d.provedor) : ''],
          ['Servidores de e-mail (MX)', d?.mx?.length ? `<span class="mono">${d.mx.slice(0, 3).map(esc).join('<br>')}</span>` : ''],
          ['E-mail descartável', d?.descartavel ? '<strong>sim</strong> — domínio de e-mail temporário, comum em golpes e cadastros falsos' : ''],
          ['Fontes indisponíveis', res.falhas.length ? esc(res.falhas.join(', ')) : ''],
        ])}
        <div class="osint-acoes">
          <button type="button" class="btn btn-primary" data-ct="pdf">${icon('printer', 'sm')}Relatório em PDF</button>
          <button type="button" class="btn btn-secondary" data-ct="copiar">${icon('copy', 'sm')}Copiar resumo</button>
          <a class="btn btn-secondary" href="#/digital/provedor">${icon('server', 'sm')}Provedor do e-mail</a>
        </div>
      </div>
    </section>
    ${alertas.map(achadoCard).join('')}
    ${perfis.map(achadoCard).join('')}
    <section class="card">
      <div class="card-head"><div><h2>Cadastros encontrados (${g.encontrado.length})</h2><p>O site informou que o e-mail já está cadastrado. Confirmado por prova de controle com um e-mail inventado.</p></div></div>
      <div class="card-body">
        ${g.encontrado.length ? cats.map((c) => `
          <p style="margin:.75rem 0 .35rem;font-weight:600;font-size:.875rem">${esc(c)} (${porCat[c].length})</p>
          <div class="list">${porCat[c].map((s) => `
            <a class="list-item" href="https://${esc(s.dominio)}" target="_blank" rel="noopener noreferrer">
              <div class="grow"><div class="list-title">${esc(s.dominio)}</div>
                <div class="list-sub">pela ${esc(CONTAS_FLUXOS[s.fluxo] || 'consulta pública')}${s.detalhes ? ' · ' + Object.entries(s.detalhes).filter(([k]) => k !== 'avatar').map(([k, v]) => `${esc(CONTAS_CAMPOS[k] || k)}: ${esc(contasValor(v))}`).join(' · ') : ''}</div></div>
              ${icon('external-link', 'sm')}
            </a>`).join('')}</div>`).join('') : '<p class="list-sub">Nenhum cadastro encontrado nos sites que responderam.</p>'}
      </div>
    </section>
    <section class="card"><div class="card-body">
      <details><summary>Sem resposta conclusiva (${g.inconclusivo.length})</summary>
        <p class="list-sub" style="margin:.5rem 0">Bloqueio contra robôs, limite de consultas, mudança no site ou resposta igual para qualquer e-mail${g.inconclusivo.some((s) => s.controle) ? ' (marcados com *, descartados pela prova de controle)' : ''}. Não indica nem descarta cadastro.</p>
        <p class="list-sub" style="line-height:1.7">${g.inconclusivo.map((s) => esc(s.dominio) + (s.controle ? '*' : '')).join(' · ')}</p>
      </details>
      <details style="margin-top:.75rem"><summary>Sem cadastro (${g.nao.length})</summary>
        <p class="list-sub" style="line-height:1.7;margin-top:.5rem">${g.nao.map((s) => esc(s.dominio)).join(' · ')}</p>
      </details>
    </div></section>
    <div class="callout" style="margin-top:1rem">${icon('info')}<span>Cadastro encontrado indica que o e-mail foi usado para criar a conta, não quem a usa nem o nome do perfil. Para dados cadastrais, registros de acesso e conteúdo, use a requisição formal à plataforma (<a href="#/digital/plataformas">Requisições às plataformas</a>).</span></div>`;
}

/** Lista com os 12 primeiros visíveis e o restante recolhido. Vazamentos (nomes curtos) em linha. */
function contasListaHtml(lista, emLinha) {
  const fmt = (xs) => (emLinha
    ? `<p style="margin:.5rem 0 0;font-size:.875rem;line-height:1.7">${xs.map(esc).join(' · ')}</p>`
    : `<ul style="margin:.6rem 0 0;padding-left:1.1rem;font-size:.875rem">${xs.map((x) => `<li style="word-break:break-word">${esc(x)}</li>`).join('')}</ul>`);
  if (lista.length <= 12) return fmt(lista);
  return fmt(lista.slice(0, 12)) + `<details style="margin-top:.5rem"><summary>Mais ${lista.length - 12}</summary>${fmt(lista.slice(12))}</details>`;
}

function contasResumoTexto() {
  const r = CONTAS.res; if (!r) return '';
  const g = contasGrupos(r);
  const linhas = [`Contas vinculadas ao e-mail ${r.email}`, `Consulta em ${OF.dataHora(new Date(r.fim))} (horário de Brasília), pelo PlantãoCheck.`, ''];
  if (r.dominio) linhas.push(`Provedor do e-mail: ${r.dominio.provedor}${r.dominio.descartavel ? ' (e-mail descartável)' : ''}`);
  linhas.push(`Cadastros encontrados: ${g.encontrado.length} de ${r.sites.length} sites verificados (${g.nao.length} sem cadastro, ${g.inconclusivo.length} sem resposta conclusiva).`);
  if (g.encontrado.length) linhas.push('', ...g.encontrado.map((s) => `- ${s.dominio} (${contasCategoria(s.categoria)})${s.detalhes ? ' — ' + Object.entries(s.detalhes).map(([k, v]) => `${CONTAS_CAMPOS[k] || k}: ${contasValor(v)}`).join('; ') : ''}`));
  for (const a of r.achados) {
    linhas.push('', `${a.titulo}${a.url ? ` — ${a.url}` : ''}`, ...a.itens.map(([k, v]) => `  ${k}: ${v}`), ...(a.modulo === 'xposedornot' ? [`  ${(a.lista || []).join(', ')}`] : (a.lista || []).map((x) => `  - ${x}`)));
  }
  return linhas.join('\n');
}

function contasRelatorio() {
  const r = CONTAS.res; if (!r) return;
  const e = esc, ass = OF.assinatura(), g = contasGrupos(r), quando = new Date(r.fim), ini = new Date(r.inicio);
  const td = 'border:1px solid #000;padding:3px 6px;vertical-align:top;font-size:9.5pt';
  const P = (t) => `<p style="text-align:justify;margin:0 0 9pt">${t}</p>`;
  const H = (t) => `<p style="margin:10pt 0 4pt"><strong>${t}</strong></p>`;
  const tabela = (cab, linhas, larg) => `<table style="width:100%;border-collapse:collapse;margin:0 0 8pt">${cab ? `<thead><tr>${cab.map((c, i) => `<th style="${td};text-align:left${larg?.[i] ? `;width:${larg[i]}` : ''}">${e(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${linhas.map((l) => `<tr>${l.map((c, i) => `<td style="${td}${!cab && i === 0 ? ';width:32%;font-weight:bold' : ''};word-break:break-word">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  let n = 0;
  let html = P(`Em ${e(OF.dataHora(ini))} (horário de Brasília), ${e(ass.nome || '[nome]')}, ${e(ass.cargo || '[cargo]')}, verificou, por meio da ferramenta de investigação digital do PlantãoCheck, em quais serviços de internet o endereço de e-mail <strong style="word-break:break-all">${e(r.email)}</strong> possui cadastro, com o resultado abaixo.`);
  html += H(`${++n}. Metodologia`);
  html += P(`A verificação foi feita a partir do servidor do PlantãoCheck, sem login, nas páginas públicas de cadastro e de entrada de ${r.sites.length} serviços. Cada serviço informa, ao receber o e-mail, se ele já está em uso. Quando o serviço indicou cadastro, a mesma consulta foi repetida com um e-mail inventado do mesmo domínio (prova de controle); se o serviço também indicou cadastro para o e-mail inventado, o resultado foi descartado como inconclusivo. Nenhuma verificação envia mensagem ou código ao titular. O motor de verificação é o do projeto de código aberto MailAccess (licença MIT), adaptado ao PlantãoCheck.`);
  html += P('Complementam a verificação: perfil público vinculado ao e-mail no Gravatar e no GitHub, chave PGP publicada em keys.openpgp.org, presença em vazamentos de dados públicos (XposedOrNot), registro de infecção por programa ladrão de senhas (Hudson Rock) e servidores de e-mail do domínio (DNS).');
  html += H(`${++n}. Resumo`);
  html += tabela(null, [
    ['Cadastros encontrados', `${g.encontrado.length} de ${r.sites.length} serviços verificados`],
    ['Sem cadastro', String(g.nao.length)],
    ['Sem resposta conclusiva', String(g.inconclusivo.length)],
    ...(r.dominio ? [['Provedor do e-mail', e(r.dominio.provedor) + (r.dominio.descartavel ? ' — domínio de e-mail descartável' : '')], ['Servidores de e-mail (MX)', e(r.dominio.mx.join(', ') || 'nenhum')]] : []),
    ['Período da consulta', `${e(OF.dataHora(ini))} a ${e(OF.dataHora(quando))}`],
  ]);
  html += H(`${++n}. Cadastros encontrados`);
  html += g.encontrado.length
    ? tabela(['Serviço', 'Categoria', 'Forma de verificação', 'Dados informados pelo serviço'], g.encontrado.map((s) => [e(s.dominio), e(contasCategoria(s.categoria)), e(CONTAS_FLUXOS[s.fluxo] || 'consulta pública'), s.detalhes ? Object.entries(s.detalhes).map(([k, v]) => `${e(CONTAS_CAMPOS[k] || k)}: ${e(contasValor(v))}`).join('<br>') : '—']), ['24%', '18%', '20%', ''])
    : P('Nenhum cadastro encontrado nos serviços que responderam.');
  if (r.achados.length) {
    html += H(`${++n}. Perfis públicos e exposição`);
    for (const a of r.achados) {
      html += `<p style="margin:6pt 0 3pt;font-size:10pt"><strong>${e(a.titulo)}</strong>${a.url ? ` — <span style="word-break:break-all">${e(a.url)}</span>` : ''}</p>`;
      html += tabela(null, [...a.itens.map(([k, v]) => [e(k), e(v)]), ...(a.lista?.length ? [['Registros', a.modulo === 'xposedornot' ? `<span style="font-size:8.5pt">${a.lista.map(e).join(', ')}</span>` : a.lista.map(e).join('<br>')]] : [])]);
    }
  }
  html += H(`${++n}. Serviços sem resposta conclusiva`);
  html += P(`<span style="font-size:9pt">${g.inconclusivo.map((s) => e(s.dominio)).join(', ') || 'nenhum'}.</span>`);
  html += P('<span style="font-size:9pt">Bloqueio contra robôs, limite de consultas, alteração do serviço ou resposta igual para qualquer e-mail. O resultado não indica nem descarta cadastro.</span>');
  html += `<div style="margin-top:28pt;text-align:center;page-break-inside:avoid">________________________________<br><strong>${e(ass.nome || '[nome]')}</strong><br>${e(ass.cargo || '[cargo]')}</div>`;
  html += `<div style="margin-top:18pt;page-break-inside:avoid;font-size:8.5pt;border-top:1px solid #000;padding-top:4pt"><strong>Notas sobre a ferramenta</strong><br>
    • Relatório gerado pelo PlantãoCheck, aplicativo web de apoio operacional, a partir de consultas automáticas a páginas públicas.<br>
    • Cadastro encontrado indica que o e-mail foi usado para criar uma conta no serviço; não identifica quem a utiliza, o nome do perfil nem a data de criação.<br>
    • Os serviços alteram suas páginas com frequência; a mesma consulta feita em outro momento pode ter resultado diferente.<br>
    • Para dados cadastrais, registros de acesso e conteúdo, recomenda-se a requisição formal ao provedor do serviço, nos termos do Marco Civil da Internet.</div>`;
  OF.imprimir('Relatório de verificação de contas vinculadas a e-mail', html);
}
