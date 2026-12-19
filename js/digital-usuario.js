/* ============================================================
   PLANTÃO CHECK — Nome de usuário em centenas de sites
   Consulta no servidor (função contas-email, tipo "usuario") com as
   definições de sites do Maigret (MIT, soxoj), adaptadas ao PlantãoCheck.
   ============================================================ */

const USU = { res: null, consultando: false };
const USU_TAGS = {
  social: 'Rede social', video: 'Vídeo', streaming: 'Vídeo', photo: 'Fotos', music: 'Música', gaming: 'Jogos', coding: 'Programação',
  tech: 'Tecnologia', forum: 'Fórum', discussion: 'Fórum', blog: 'Blog', news: 'Notícias', dating: 'Relacionamento', shopping: 'Compras',
  finance: 'Finanças', crypto: 'Cripto', business: 'Negócios', professional: 'Profissional', education: 'Educação', art: 'Arte', design: 'Design',
  hobby: 'Hobby', sport: 'Esporte', messaging: 'Mensagens', sharing: 'Compartilhamento', links: 'Links', wiki: 'Wiki', porn: 'Conteúdo adulto', adult: 'Conteúdo adulto',
  freelance: 'Freelance', review: 'Avaliações', auto: 'Automóveis', travel: 'Viagem', books: 'Livros', movies: 'Filmes',
};
function usuCategoria(tags) { for (const t of tags || []) if (USU_TAGS[t]) return USU_TAGS[t]; return 'Outros'; }

function renderUsuario() {
  setTitle('Nome de usuário em sites');
  const inicial = new URLSearchParams(location.hash.split('?')[1] || '').get('u') || '';
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Nome de usuário em sites</h1>
        <p>Procure o mesmo nome de usuário (apelido, @) em cerca de 650 redes sociais, fóruns, jogos e serviços, incluindo sites brasileiros.</p>
      </header>
      <section class="card">
        <form class="card-body" id="usForm" novalidate>
          <div class="field"><label for="usValor">Nome de usuário</label>
            <input type="text" id="usValor" class="mono" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="Ex.: fulano.silva ou @fulano_silva" value="${esc(inicial)}" /></div>
          <div class="osint-acoes">
            <button type="submit" class="btn btn-primary" id="usBotao">${icon('search', 'sm')}Procurar</button>
            <span class="list-sub">Leva de 20 a 60 segundos.</span>
          </div>
          <div class="callout" style="margin-top:1rem">${icon('info')}<span>A consulta abre a página pública de perfil de cada site, a partir do servidor do PlantãoCheck, sem login. Cada perfil encontrado é conferido com um nome inventado: se o site responder igual, o resultado é descartado. <strong>Mesmo nome não é a mesma pessoa</strong>: abra cada perfil e confirme pelo conteúdo (foto, amigos, cidade, mensagens).</span></div>
        </form>
      </section>
      <div id="usProgresso"></div>
      <div id="usResultado"></div>
      <section class="section"><p class="list-sub">Definições de sites do <a href="https://github.com/soxoj/maigret" target="_blank" rel="noopener noreferrer">Maigret</a>, de soxoj (licença MIT), adaptadas ao PlantãoCheck.</p></section>
    </div>`);
  $('usForm').addEventListener('submit', (e) => { e.preventDefault(); usuConsultar(); });
  $('usResultado').addEventListener('click', (e) => {
    const b = e.target.closest('[data-us]');
    if (!b) return;
    if (b.dataset.us === 'pdf') usuRelatorio();
    else if (b.dataset.us === 'copiar') OF.copiarTexto(usuResumo(), b);
  });
  if (USU.res && (!inicial || USU.res.usuario === inicial.replace(/^@+/, ''))) { $('usValor').value = USU.res.usuario; usuMostrar(USU.res); }
  else if (inicial) usuConsultar();
}

async function usuConsultar() {
  const valor = $('usValor').value.trim().replace(/^@+/, '');
  if (!/^[\p{L}\p{N}._-]{2,40}$/u.test(valor)) { showToast('Use só letras, números, ponto, hífen ou sublinhado.'); $('usValor').focus(); return; }
  if (USU.consultando) return;
  USU.consultando = true; USU.res = null;
  const botao = $('usBotao');
  botao.disabled = true; botao.innerHTML = `${icon('loader-circle', 'sm spin')}Procurando…`;
  $('usResultado').innerHTML = '';
  const vivo = { total: 0, feitos: 0, enc: [], nao: 0, inc: 0 };
  const desenhar = () => {
    const el = $('usProgresso'); if (!el) return;
    const pct = vivo.total ? Math.round((vivo.feitos / vivo.total) * 100) : 0;
    el.innerHTML = `<section class="card"><div class="card-body">
      <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
      <p class="list-sub" style="margin-top:.5rem">${vivo.feitos} de ${vivo.total || '…'} sites · <strong>${vivo.enc.length}</strong> perfis encontrados · ${vivo.nao} sem perfil · ${vivo.inc} sem resposta conclusiva</p>
      ${vivo.enc.length ? `<p class="list-sub" style="margin-top:.35rem">${vivo.enc.slice(-10).map((d) => `<span class="pill ok">${esc(d)}</span>`).join(' ')}</p>` : ''}
    </div></section>`;
  };
  desenhar();
  try {
    const fim = await osintServidor({ tipo: 'usuario', valor }, (ev) => {
      if (ev.tipo === 'inicio') vivo.total = ev.total;
      else if (ev.tipo === 'site') {
        vivo.feitos = ev.feitos;
        if (ev.site.veredito === 'encontrado') vivo.enc.push(ev.site.nome);
        else if (ev.site.veredito === 'nao' || ev.site.veredito === 'nao_aplicavel') vivo.nao++;
        else vivo.inc++;
      }
      desenhar();
    });
    USU.res = fim;
    if ($('usProgresso')) { $('usProgresso').innerHTML = ''; usuMostrar(fim); }
  } catch (err) {
    if ($('usProgresso')) $('usProgresso').innerHTML = `<div class="callout danger">${icon('triangle-alert')}<span>${esc(err.message || 'Falha na consulta.')}</span></div>`;
  } finally {
    USU.consultando = false;
    const b = $('usBotao'); if (b) { b.disabled = false; b.innerHTML = `${icon('search', 'sm')}Procurar`; }
  }
}

function usuGrupos(r) {
  const enc = r.sites.filter((s) => s.veredito === 'encontrado');
  const nao = r.sites.filter((s) => s.veredito === 'nao' || s.veredito === 'nao_aplicavel');
  const inc = r.sites.filter((s) => !enc.includes(s) && !nao.includes(s));
  return { enc, nao, inc };
}

function usuMostrar(r) {
  const { enc, nao, inc } = usuGrupos(r);
  const porCat = {};
  for (const s of enc) (porCat[s.br ? 'Sites brasileiros' : usuCategoria(s.tags)] ||= []).push(s);
  const cats = Object.keys(porCat).sort((a, b) => (b === 'Sites brasileiros') - (a === 'Sites brasileiros') || porCat[b].length - porCat[a].length);
  $('usResultado').innerHTML = `
    <section class="card">
      <div class="card-head"><div><h2 class="mono">@${esc(r.usuario)}</h2><p>Consulta em ${esc(OF.dataHora(new Date(r.fim)))}</p></div></div>
      <div class="card-body">
        ${linhasKV([
          ['Perfis encontrados', `<strong>${enc.length}</strong> de ${r.sites.length} sites verificados`],
          ['Sem perfil', String(nao.length)],
          ['Sem resposta conclusiva', `${inc.length} <span class="list-sub">(site bloqueou, demorou ou responde igual para qualquer nome)</span>`],
        ])}
        <div class="osint-acoes">
          <button type="button" class="btn btn-primary" data-us="pdf">${icon('printer', 'sm')}Relatório em PDF</button>
          <button type="button" class="btn btn-secondary" data-us="copiar">${icon('copy', 'sm')}Copiar lista</button>
          <a class="btn btn-secondary" href="#/osint">${icon('user-search', 'sm')}Pesquisa OSINT</a>
        </div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><div><h2>Perfis encontrados (${enc.length})</h2><p>Abra cada perfil e confirme se é a mesma pessoa. Para preservar, use o Registro de evidência digital.</p></div></div>
      <div class="card-body">
        ${enc.length ? cats.map((c) => `
          <p style="margin:.75rem 0 .35rem;font-weight:600;font-size:.875rem">${esc(c)} (${porCat[c].length})</p>
          <div class="list">${porCat[c].map((s) => `
            <a class="list-item" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">
              <div class="grow"><div class="list-title">${esc(s.nome)}</div><div class="list-sub" style="word-break:break-all">${esc(s.url)}</div></div>
              ${icon('external-link', 'sm')}
            </a>`).join('')}</div>`).join('') : '<p class="list-sub">Nenhum perfil encontrado nos sites que responderam.</p>'}
      </div>
    </section>
    <section class="card"><div class="card-body">
      <details><summary>Sem resposta conclusiva (${inc.length})</summary>
        <p class="list-sub" style="line-height:1.7;margin-top:.5rem">${inc.map((s) => esc(s.nome) + (s.controle ? '*' : '')).join(' · ')}</p>
        ${inc.some((s) => s.controle) ? '<p class="list-sub">* descartados pela prova de controle: o site respondeu igual para um nome inventado.</p>' : ''}
      </details>
    </div></section>`;
}

function usuResumo() {
  const r = USU.res; if (!r) return '';
  const { enc } = usuGrupos(r);
  return [`Perfis com o nome de usuário "${r.usuario}" — consulta em ${OF.dataHora(new Date(r.fim))} (horário de Brasília), pelo PlantãoCheck.`, `${enc.length} perfis encontrados em ${r.sites.length} sites verificados:`, '', ...enc.map((s) => `- ${s.nome}: ${s.url}`)].join('\n');
}

function usuRelatorio() {
  const r = USU.res; if (!r) return;
  const e = esc, ass = OF.assinatura(), { enc, nao, inc } = usuGrupos(r);
  const td = 'border:1px solid #000;padding:3px 6px;vertical-align:top;font-size:9.5pt';
  const P = (t) => `<p style="text-align:justify;margin:0 0 9pt">${t}</p>`;
  const H = (t) => `<p style="margin:10pt 0 4pt"><strong>${t}</strong></p>`;
  let html = P(`Em ${e(OF.dataHora(new Date(r.inicio)))} (horário de Brasília), ${e(ass.nome || '[nome]')}, ${e(ass.cargo || '[cargo]')}, pesquisou, por meio da ferramenta de investigação digital do PlantãoCheck, perfis públicos com o nome de usuário <strong>${e(r.usuario)}</strong>, com o resultado abaixo.`);
  html += H('1. Metodologia');
  html += P(`A partir do servidor do PlantãoCheck, sem login, foi consultado o endereço público de perfil de ${r.sites.length} sites (redes sociais, fóruns, jogos e outros serviços), verificando-se se a página do usuário existe. Para cada perfil encontrado, a consulta foi repetida com um nome de usuário inventado (prova de controle); se o site também indicou perfil para o nome inventado, o resultado foi descartado. As definições de sites são as do projeto de código aberto Maigret (licença MIT), adaptadas ao PlantãoCheck.`);
  html += H('2. Resumo');
  html += `<table style="width:100%;border-collapse:collapse;margin:0 0 8pt">${[['Perfis encontrados', `${enc.length} de ${r.sites.length} sites verificados`], ['Sem perfil', String(nao.length)], ['Sem resposta conclusiva', String(inc.length)], ['Período da consulta', `${OF.dataHora(new Date(r.inicio))} a ${OF.dataHora(new Date(r.fim))}`]].map(([k, v]) => `<tr><td style="${td};width:32%;font-weight:bold">${e(k)}</td><td style="${td}">${e(v)}</td></tr>`).join('')}</table>`;
  html += H('3. Perfis encontrados');
  html += enc.length
    ? `<table style="width:100%;border-collapse:collapse;margin:0 0 8pt"><thead><tr><th style="${td};text-align:left;width:26%">Site</th><th style="${td};text-align:left;width:20%">Categoria</th><th style="${td};text-align:left">Endereço do perfil</th></tr></thead><tbody>${enc.map((s) => `<tr><td style="${td}">${e(s.nome)}</td><td style="${td}">${e(s.br ? 'Site brasileiro' : usuCategoria(s.tags))}</td><td style="${td};word-break:break-all;font-size:8.5pt">${e(s.url)}</td></tr>`).join('')}</tbody></table>`
    : P('Nenhum perfil encontrado nos sites que responderam.');
  html += H('4. Sites sem resposta conclusiva');
  html += P(`<span style="font-size:8.5pt">${inc.map((s) => e(s.nome)).join(', ') || 'nenhum'}.</span>`);
  html += `<div style="margin-top:28pt;text-align:center;page-break-inside:avoid">________________________________<br><strong>${e(ass.nome || '[nome]')}</strong><br>${e(ass.cargo || '[cargo]')}</div>`;
  html += `<div style="margin-top:18pt;page-break-inside:avoid;font-size:8.5pt;border-top:1px solid #000;padding-top:4pt"><strong>Notas sobre a ferramenta</strong><br>
    • Relatório gerado pelo PlantãoCheck, aplicativo web de apoio operacional, a partir de consultas automáticas a páginas públicas.<br>
    • Perfil com o mesmo nome de usuário não significa que pertença à mesma pessoa; a vinculação depende de análise do conteúdo de cada perfil.<br>
    • Os sites mudam com frequência; a mesma consulta em outro momento pode ter resultado diferente. Recomenda-se preservar os perfis de interesse (captura com data e endereço) e requisitar os dados formalmente às plataformas.</div>`;
  OF.imprimir('Relatório de pesquisa de nome de usuário', html);
}
