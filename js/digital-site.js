/* ============================================================
   PLANTÃO CHECK — Análise de site suspeito
   Consulta feita pelo servidor (função contas-email, tipo "site"):
   redirecionamentos, tecnologia, contatos e rastreadores na página,
   registro do domínio, certificados, DNS e Arquivo da Web.
   Módulos inspirados no web-check (Alicia Sykes, MIT).
   ============================================================ */

const SI = { res: null, consultando: false };
const siData = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
const siIdade = (iso) => {
  if (!iso) return '';
  const d = Math.round((Date.now() - new Date(iso).getTime()) / 86400000);
  return d < 1 ? ' (hoje)' : d < 60 ? ` (há ${d} dias)` : d < 730 ? ` (há ${Math.round(d / 30)} meses)` : ` (há ${Math.round(d / 365)} anos)`;
};

function renderSite() {
  setTitle('Análise de site');
  const inicial = new URLSearchParams(location.hash.split('?')[1] || '').get('d') || '';
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Análise de site suspeito</h1>
        <p>Para lojas falsas, phishing e golpes: idade do domínio e do certificado, para onde o site redireciona, quem hospeda, a plataforma usada e os contatos, CNPJ, PIX e códigos de rastreamento que aparecem na página — esses códigos ligam sites diferentes do mesmo responsável.</p>
      </header>
      <section class="card"><form class="card-body" id="siForm" novalidate>
        <div class="field"><label for="siDominio">Site ou domínio</label>
          <input type="text" id="siDominio" class="mono" autocomplete="off" spellcheck="false" placeholder="Ex.: loja-suspeita.com.br ou https://…" value="${esc(inicial)}" /></div>
        <div class="osint-acoes"><button type="submit" class="btn btn-primary" id="siBotao">${icon('search', 'sm')}Analisar</button><span class="list-sub">Leva de 5 a 30 segundos.</span></div>
        <div class="callout" style="margin-top:.5rem">${icon('info')}<span>O site é acessado pelo <strong>servidor do PlantãoCheck</strong>, como um visitante comum, sem expor o seu IP. Ainda assim, o responsável pelo site pode ver que houve um acesso.</span></div>
      </form></section>
      <div id="siResultado"></div>
      <p class="list-sub" style="text-align:center">Verificações inspiradas no <a href="https://github.com/lissy93/web-check" target="_blank" rel="noopener noreferrer">web-check</a> (licença MIT). Fontes: RDAP (Registro.br e registros internacionais), crt.sh, Google Public DNS e Internet Archive.</p>
    </div>`);
  $('siForm').addEventListener('submit', (e) => { e.preventDefault(); siConsultar(); });
  if (inicial) siConsultar();
  else if (SI.res) siMostrar();
}

async function siConsultar() {
  const valor = $('siDominio').value.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '');
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(valor)) { showToast('Informe um domínio, como loja.com.br.'); return; }
  if (SI.consultando) return;
  SI.consultando = true;
  const out = $('siResultado'), etapas = [];
  $('siBotao').disabled = true;
  const prog = () => { if ($('siResultado')) out.innerHTML = `<div class="callout">${icon('loader-circle', 'sm spin')}<span>Analisando ${esc(valor)}…${etapas.length ? '<br>' + etapas.map((e) => `${e.ok ? '✓' : '✗'} ${esc(e.etapa)}`).join('<br>') : ''}</span></div>`; };
  prog();
  try {
    SI.res = await osintServidor({ tipo: 'site', valor }, (e) => { if (e.tipo === 'etapa') { etapas.push(e); prog(); } });
    siMostrar();
  } catch (e) {
    if ($('siResultado')) out.innerHTML = `<div class="callout danger">${icon('triangle-alert')}<span>${esc(e.message || 'Falha na análise.')}</span></div>`;
  } finally { SI.consultando = false; if ($('siBotao')) $('siBotao').disabled = false; }
}

function siLinks(lista, fn) { return lista.map((v) => { const [r, u] = fn(v); return `<a class="btn btn-secondary btn-sm" href="${esc(u)}"${u.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(r)}</a>`; }).join(' '); }

function siMostrar() {
  const r = SI.res, out = $('siResultado'); if (!out || !r) return;
  const p = r.pagina, e = encodeURIComponent;
  const ips = [...r.dns.a, ...r.dns.aaaa];
  const kv = (l) => linhasKV(l.filter(([, v]) => v));
  out.innerHTML = `
    ${r.alertas.length ? `<div class="callout danger" style="margin-bottom:1rem">${icon('triangle-alert')}<span>${r.alertas.map(esc).join('<br>')}</span></div>` : ''}
    <section class="card">
      <div class="card-head"><div><h2 class="mono">${esc(r.dominio)}</h2><p>${esc(r.final?.titulo || 'Sem título')}${r.final ? ` · HTTP ${r.final.status}` : ''}</p></div></div>
      <div class="card-body">
        ${kv([
          ['Domínio registrado em', r.registro?.criado ? esc(siData(r.registro.criado) + siIdade(r.registro.criado)) : ''],
          ['Titular do domínio', esc([r.registro?.titular, r.registro?.documento].filter(Boolean).join(' — '))],
          ['Registrador', esc(r.registro?.registrador || '')],
          ['Expira em', esc(siData(r.registro?.expira))],
          ['Primeiro certificado SSL', r.certificados?.primeiro ? esc(siData(r.certificados.primeiro) + siIdade(r.certificados.primeiro)) : ''],
          ['Certificados emitidos', r.certificados ? `${r.certificados.total}${r.certificados.emissores.length ? ' · ' + esc(r.certificados.emissores.join(', ')) : ''}` : ''],
          ['No Arquivo da Web', r.arquivo?.primeira ? `desde ${esc(siData(r.arquivo.primeira))}, última captura ${esc(siData(r.arquivo.ultima))}` : r.arquivo ? 'nunca capturado' : ''],
          ['IP do servidor', ips.map((i) => `<a href="#/digital/provedor?q=${e(i)}">${esc(i)}</a>`).join(', ')],
          ['Servidores DNS', esc(r.dns.ns.join(', ') || r.registro?.servidores.join(', ') || '')],
          ['E-mail do domínio (MX)', esc(r.dns.mx.join(', '))],
          ['Plataforma e tecnologia', esc(r.tecnologias.join(', '))],
        ])}
        <div class="copy-bar">
          <button type="button" class="btn btn-primary btn-sm" id="siRel">${icon('printer', 'sm')}Relatório</button>
          <a class="btn btn-secondary btn-sm" href="#/digital/provedor?q=${e(r.dominio)}">Titular, abuso e ofício${icon('chevron-right', 'sm')}</a>
          <a class="btn btn-secondary btn-sm" href="https://web.archive.org/web/*/${e(r.dominio)}*" target="_blank" rel="noopener noreferrer">Arquivo da Web${icon('external-link', 'sm')}</a>
          <a class="btn btn-secondary btn-sm" href="https://urlscan.io/domain/${e(r.dominio)}" target="_blank" rel="noopener noreferrer">urlscan.io${icon('external-link', 'sm')}</a>
          <a class="btn btn-secondary btn-sm" href="https://www.virustotal.com/gui/domain/${e(r.dominio)}" target="_blank" rel="noopener noreferrer">VirusTotal${icon('external-link', 'sm')}</a>
        </div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><div><h2>Na página</h2><p>Dados que o próprio site publica.</p></div></div>
      <div class="card-body">
        ${[
          ['CNPJ', p.cnpjs, (c) => [c, `https://cnpj.biz/${c.replace(/\D/g, '')}`]],
          ['WhatsApp', p.whatsapp, (t) => [t, `#/osint/telefone?n=${e(t)}`]],
          ['Telefones', p.telefones, (t) => [t, `#/osint/telefone?n=${e(t)}`]],
          ['E-mails', p.emails, (m) => [m, `#/osint/contas?email=${e(m)}`]],
          ['Redes sociais', p.redes, (u) => [u.replace(/^https?:\/\/(www\.)?/, ''), u]],
          ['Carteiras cripto', p.cripto, (a) => [a.slice(0, 10) + '…' + a.slice(-6), `#/digital/cripto?a=${e(a)}`]],
        ].filter(([, l]) => l.length).map(([t, l, fn]) => `<div style="margin-bottom:.75rem"><div class="list-title" style="margin-bottom:.3rem">${t}</div><div style="display:flex;flex-wrap:wrap;gap:.35rem">${siLinks(l, fn)}</div></div>`).join('') || '<p class="list-sub">Nenhum contato, CNPJ ou rede social encontrado no código da página inicial.</p>'}
        ${p.pix.length ? `<div style="margin-bottom:.75rem"><div class="list-title">PIX copia e cola</div>${p.pix.map((x) => `<div class="list-sub mono" style="word-break:break-all">${esc(x)}</div>`).join('')}<a class="btn btn-secondary btn-sm" href="#/digital/extrator" id="siPix" style="margin-top:.35rem">Decodificar no extrator</a></div>` : ''}
        ${p.rastreadores.length ? `<div class="callout" style="margin-top:.5rem">${icon('fingerprint')}<span><strong>Códigos de rastreamento (pivôs):</strong> ${p.rastreadores.map(([n, id]) => `${esc(n)}: <a class="mono" href="https://www.google.com/search?q=${e('"' + id + '"')}" target="_blank" rel="noopener noreferrer">${esc(id)}</a>`).join(' · ')}<br>O mesmo código em outro site indica o mesmo responsável pela conta de anúncios ou de estatística. Pesquise-o no Google, no <a href="https://publicwww.com/websites/${e('"' + p.rastreadores[0][1] + '"')}/" target="_blank" rel="noopener noreferrer">PublicWWW</a> ou no <a href="https://builtwith.com/relationships/${e(r.dominio)}" target="_blank" rel="noopener noreferrer">BuiltWith</a>; o titular sai por requisição ao Google ou à Meta.</span></div>` : ''}
      </div>
    </section>
    ${r.saltos.length > 1 || r.final ? `<section class="card"><div class="card-head"><div><h2>Acesso técnico</h2><p>Redirecionamentos e cabeçalhos da resposta.</p></div></div>
      <div class="card-body">
        ${r.saltos.length ? `<div class="list">${r.saltos.map((s, i) => `<div class="list-item"><div class="grow" style="min-width:0"><div class="list-title mono" style="word-break:break-all">${i + 1}. ${esc(s.url)}</div><div class="list-sub">HTTP ${s.status}${s.local ? ` → ${esc(s.local)}` : ''}</div></div></div>`).join('')}</div>` : ''}
        ${r.final?.cabecalhos.length ? `<details style="margin-top:.5rem"><summary>Cabeçalhos</summary>${linhasKV(r.final.cabecalhos.map(([k, v]) => [esc(k), `<span class="mono" style="word-break:break-all">${esc(v)}</span>`]))}</details>` : ''}
        ${r.certificados?.outrosNomes.length ? `<details style="margin-top:.5rem"><summary>Outros domínios nos mesmos certificados (${r.certificados.outrosNomes.length})</summary><p class="list-sub" style="line-height:1.8">${r.certificados.outrosNomes.map((n) => `<a href="#/digital/site?d=${e(n)}">${esc(n)}</a>`).join(', ')}</p></details>` : ''}
        ${r.dns.txt.length ? `<details style="margin-top:.5rem"><summary>Registros TXT (verificações de Google, Facebook etc.)</summary>${r.dns.txt.map((t) => `<div class="list-sub mono" style="word-break:break-all">${esc(t)}</div>`).join('')}</details>` : ''}
      </div></section>` : ''}
    ${r.falhas.length ? `<p class="list-sub">Fontes indisponíveis: ${esc(r.falhas.join('; '))}.</p>` : ''}`;
  $('siRel').addEventListener('click', siRelatorio);
  $('siPix')?.addEventListener('click', () => { EX.texto = p.pix.join('\n'); EX.origem = 'PIX publicado em ' + r.dominio; EX.res = exExtrair(EX.texto); });
}

function siRelatorio() {
  const r = SI.res, p = r.pagina, a = OF.assinatura();
  const td = 'border:1px solid #000;padding:3pt 5pt;font-size:9pt;vertical-align:top';
  const linha = (k, v) => (v ? `<tr><td style="${td};width:32%"><strong>${esc(k)}</strong></td><td style="${td};word-break:break-word">${esc(v)}</td></tr>` : '');
  const corpo = `
    <p style="text-align:justify">Em ${esc(OF.dataHora(new Date(r.fim)))}, foi analisado o site <strong>${esc(r.dominio)}</strong> por meio de acesso automatizado a partir do servidor do PlantãoCheck, como visitante comum e sem login, e de consulta a registros públicos, com o resultado abaixo.</p>
    ${r.alertas.length ? `<p><strong>Pontos de atenção:</strong></p><ul>${r.alertas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <p><strong>1. Domínio e hospedagem</strong></p>
    <table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt">
      ${linha('Título da página', r.final?.titulo)}${linha('Endereço final', r.final?.url)}
      ${linha('Registrado em', r.registro?.criado && siData(r.registro.criado))}${linha('Titular do domínio', [r.registro?.titular, r.registro?.documento].filter(Boolean).join(' — '))}
      ${linha('Registrador', r.registro?.registrador)}${linha('Expira em', r.registro?.expira && siData(r.registro.expira))}
      ${linha('Primeiro certificado SSL', r.certificados?.primeiro && siData(r.certificados.primeiro))}${linha('Certificados emitidos', r.certificados && `${r.certificados.total} (${r.certificados.emissores.join(', ')})`)}
      ${linha('Arquivo da Web', r.arquivo?.primeira ? `primeira captura em ${siData(r.arquivo.primeira)}, última em ${siData(r.arquivo.ultima)}` : r.arquivo ? 'sem capturas' : '')}
      ${linha('IP do servidor', [...r.dns.a, ...r.dns.aaaa].join(', '))}${linha('Servidores DNS', r.dns.ns.join(', '))}${linha('E-mail do domínio (MX)', r.dns.mx.join(', '))}
      ${linha('Plataforma e tecnologia', r.tecnologias.join(', '))}
    </table>
    <p><strong>2. Dados publicados na página</strong></p>
    <table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt">
      ${linha('CNPJ', p.cnpjs.join(', '))}${linha('WhatsApp', p.whatsapp.join(', '))}${linha('Telefones', p.telefones.join(', '))}${linha('E-mails', p.emails.join(', '))}
      ${linha('Redes sociais', p.redes.join(' · '))}${linha('PIX copia e cola', p.pix.join(' · '))}${linha('Carteiras cripto', p.cripto.join(', '))}
      ${linha('Códigos de rastreamento', p.rastreadores.map(([n, id]) => `${n}: ${id}`).join(' · '))}
    </table>
    ${r.saltos.length ? `<p><strong>3. Redirecionamentos</strong></p><table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt">${r.saltos.map((s, i) => `<tr><td style="${td};width:5%">${i + 1}</td><td style="${td};word-break:break-all">${esc(s.url)}</td><td style="${td};width:12%">HTTP ${s.status}</td></tr>`).join('')}</table>` : ''}
    ${r.certificados?.outrosNomes.length ? `<p><strong>4. Outros domínios nos mesmos certificados</strong></p><p style="font-size:9.5pt">${esc(r.certificados.outrosNomes.join(', '))}</p>` : ''}
    ${r.falhas.length ? `<p style="font-size:9.5pt">Fontes indisponíveis no momento: ${esc(r.falhas.join('; '))}.</p>` : ''}
    <p style="text-align:justify;font-size:10pt"><em>Notas: o conteúdo de sites muda a qualquer momento; para uso como prova, preserve a página (captura com data e URL, Arquivo da Web ou ata notarial) e requisite ao provedor de hospedagem e ao registrador os dados do responsável. Fontes: RDAP (Registro.br e registros regionais), crt.sh (transparência de certificados), Google Public DNS e Internet Archive. Verificações inspiradas no projeto web-check (licença MIT).</em></p>
    <div style="margin-top:28pt;text-align:center;page-break-inside:avoid">________________________________<br><strong>${esc(a.nome || '[nome]')}</strong><br>${esc(a.cargo || '[cargo]')}</div>`;
  OF.imprimir('Relatório de análise de site', corpo);
}
