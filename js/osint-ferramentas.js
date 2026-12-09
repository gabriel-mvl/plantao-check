/* ============================================================
   PLANTÃO CHECK — Ferramentas de investigação (OSINT, fase 1)
   1. Captura de evidência digital (hash SHA-256 + termo)
   2. Provedor por IP, domínio ou e-mail (RDAP/DNS) + ofícios
   3. Requisições às plataformas (canais, regras, preservação)
   4. Metadados de fotos e vídeos (EXIF/QuickTime), no aparelho
   Arquivos nunca saem do aparelho: o hash e os metadados são
   calculados no navegador. Consultas de IP/domínio vão a serviços
   públicos de registro (Registro.br, RIRs, ipinfo.io, dns.google).
   ============================================================ */

// ── Utilidades ────────────────────────────────────────────────
const OF = {
  meses: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
  extenso(d = new Date()) { return `${d.getDate()} de ${OF.meses[d.getMonth()]} de ${d.getFullYear()}`; },
  dataHora(d) {
    return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  },
  bytes(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1).replace('.', ',')} KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;
    return `${(n / 1073741824).toFixed(2).replace('.', ',')} GB`;
  },
  async sha256(file) {
    const buf = await file.arrayBuffer();
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
  },
  agoraLocal() {
    const d = new Date(); d.setSeconds(0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  },
  unidade() {
    const u = typeof profileUnit === 'function' ? profileUnit() : null;
    if (!u) showToast('Cadastre sua unidade em Ajustes para o cabeçalho do documento.');
    return u;
  },
  /** Gera documento com cabeçalho oficial e abre a impressão. */
  imprimir(titulo, corpoHtml) {
    const u = OF.unidade(); if (!u) return;
    PCDoc._lastHtml = PCDoc._docHtml(u, titulo, corpoHtml);
    PCDoc._lastDoc = { titulo };
    PCDoc._print();
  },
  async copiarHtml(titulo, corpoHtml, btn) {
    const html = `<p style="text-align:center"><strong>${esc(titulo)}</strong></p>${corpoHtml}`;
    const ok = await PCDoc.copyRich(html);
    OF.feedback(btn, ok);
  },
  async copiarTexto(texto, btn) {
    let ok = false;
    try { await navigator.clipboard.writeText(texto); ok = true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = texto; document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    OF.feedback(btn, ok);
  },
  feedback(btn, ok) {
    if (!btn) { showToast(ok ? 'Copiado' : 'Não foi possível copiar'); return; }
    const old = btn.innerHTML;
    btn.innerHTML = ok ? `${icon('check', 'sm')}Copiado` : 'Não foi possível copiar';
    btn.classList.toggle('copied', ok);
    setTimeout(() => { btn.innerHTML = old; btn.classList.remove('copied'); }, 2200);
  },
  assinatura() {
    const nome = S.profile?.nome || S.user?.name || '';
    const cargo = S.profile?.cargo || '';
    return { nome, cargo };
  },
  /** Bloco de texto pronto com botão de copiar. */
  blocoTexto(id, titulo, texto, nota) {
    return `
      <section class="card">
        <div class="card-head"><div><h2>${esc(titulo)}</h2>${nota ? `<p>${esc(nota)}</p>` : ''}</div></div>
        <div class="card-body">
          <textarea id="${id}" class="of-texto" rows="14" spellcheck="false">${esc(texto)}</textarea>
          <div class="copy-bar"><button type="button" class="btn btn-secondary btn-sm" data-of-copiar="${id}">${icon('copy', 'sm')}Copiar texto</button></div>
        </div>
      </section>`;
  },
};

// Botões "Copiar texto" dos blocos gerados
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-of-copiar]');
  if (!b) return;
  const ta = document.getElementById(b.dataset.ofCopiar);
  if (ta) OF.copiarTexto(ta.value, b);
});

// ── Ferramentas no topo da página OSINT ───────────────────────
const OSINT_FERRAMENTAS = [
  { rota: '/osint/captura', icone: 'fingerprint', titulo: 'Captura de evidência digital', sub: 'Hash SHA-256, cópia no Wayback e termo para o procedimento' },
  { rota: '/osint/provedor', icone: 'server', titulo: 'Provedor por IP, domínio ou e-mail', sub: 'Quem responde pelo IP ou site, com ofício e representação' },
  { rota: '/osint/plataformas', icone: 'gavel', titulo: 'Requisições às plataformas', sub: 'Canais oficiais, o que exige ordem judicial e preservação' },
  { rota: '/osint/metadados', icone: 'image', titulo: 'Metadados de foto e vídeo', sub: 'Data, aparelho e GPS, lidos no próprio aparelho' },
];

function osintFerramentasHtml() {
  return `
    <section class="section">
      <div class="section-head"><h2>Ferramentas de investigação</h2></div>
      <div class="tile-grid">${OSINT_FERRAMENTAS.map((f) => `
        <a class="tile" href="#${f.rota}" style="--cat:var(--cat-ferramentas)">
          <span class="tile-icon">${icon(f.icone)}</span>
          <span class="tile-text"><span class="tile-title">${esc(f.titulo)}</span><span class="tile-sub">${esc(f.sub)}</span></span>
        </a>`).join('')}</div>
    </section>`;
}

/* ============================================================
   1. CAPTURA DE EVIDÊNCIA DIGITAL
   ============================================================ */
const CAP = { arquivos: [], arquivados: {} };

function renderCaptura() {
  setTitle('Captura de evidência digital', '/osint');
  CAP.arquivos = []; CAP.arquivados = {};
  const ass = OF.assinatura();
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Captura de evidência digital</h1>
        <p>Registre prints, vídeos e páginas com código de integridade (hash SHA-256) e gere o termo para juntar ao procedimento, conforme a cadeia de custódia (arts. 158-A a 158-F do CPP).</p>
      </header>
      <div class="callout" style="margin-bottom:1rem">${icon('info')}<span>Os arquivos <strong>não saem do seu aparelho</strong>: o hash é calculado no navegador. Guarde os arquivos originais sem editar, renomear ou recomprimir; qualquer alteração muda o hash.</span></div>

      <section class="card">
        <div class="card-head"><div><h2>1. Conteúdo</h2><p>De onde veio o material capturado.</p></div></div>
        <div class="card-body">
          <div class="field"><label for="capUrls">Endereço(s) da página ou perfil <span class="opt-tag">(um por linha)</span></label>
            <textarea id="capUrls" rows="3" placeholder="https://www.instagram.com/perfil/&#10;https://www.exemplo.com.br/anuncio/123" spellcheck="false"></textarea></div>
          <div class="form-grid">
            <div class="field"><label for="capPlataforma">Plataforma / identificação do perfil</label>
              <input type="text" id="capPlataforma" placeholder="Ex.: Instagram, perfil @usuario" /></div>
            <div class="field"><label for="capMetodo">Forma de captura</label>
              <select id="capMetodo">
                <option>Captura de tela (print) em computador</option>
                <option>Captura de tela (print) em celular</option>
                <option>Gravação de tela em vídeo</option>
                <option>Download do arquivo original</option>
                <option>Página salva em PDF pelo navegador</option>
                <option>Arquivo entregue pela vítima/declarante</option>
              </select></div>
          </div>
          <div class="field"><label for="capDescricao">Descrição do que foi capturado</label>
            <textarea id="capDescricao" rows="3" placeholder="Ex.: publicação de 05/12/2026 com ameaças à vítima, com 3 comentários; perfil com 1.200 seguidores."></textarea></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>2. Arquivos</h2><p>Prints, vídeos, PDFs. O hash é calculado na hora.</p></div></div>
        <div class="card-body">
          <label class="of-drop" for="capArquivos">${icon('upload')}<span><strong>Escolher arquivos</strong> ou arrastar para cá</span>
            <input type="file" id="capArquivos" multiple /></label>
          <div id="capLista"></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>3. Cópia independente (Wayback Machine)</h2><p>Arquivo público e datado da página, feito pelo Internet Archive. Não funciona para conteúdo que exige login.</p></div></div>
        <div class="card-body">
          <div class="copy-bar" style="margin-top:0">
            <button type="button" class="btn btn-secondary btn-sm" id="capSalvarWb">${icon('external-link', 'sm')}Arquivar as páginas agora</button>
            <button type="button" class="btn btn-ghost btn-sm" id="capBuscarWb">${icon('refresh-cw', 'sm')}Buscar cópias arquivadas</button>
          </div>
          <p class="list-sub" style="margin-top:.5rem">Abra o arquivamento, aguarde a conclusão na aba do Internet Archive e depois toque em “Buscar cópias arquivadas”.</p>
          <div id="capWb"></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>4. Registro</h2></div></div>
        <div class="card-body">
          <div class="form-grid">
            <div class="field"><label for="capProc">Procedimento <span class="opt-tag">(opcional)</span></label>
              <input type="text" id="capProc" placeholder="Ex.: BO nº AB1234/2026 ou IP nº 123/2026" /></div>
            <div class="field"><label for="capQuando">Data e hora da captura</label>
              <input type="datetime-local" id="capQuando" value="${OF.agoraLocal()}" /></div>
            <div class="field"><label for="capNome">Responsável pela captura</label>
              <input type="text" id="capNome" value="${esc(ass.nome)}" /></div>
            <div class="field"><label for="capCargo">Cargo</label>
              <input type="text" id="capCargo" value="${esc(ass.cargo)}" /></div>
          </div>
          <div class="field"><label for="capEquip">Equipamento e navegador utilizados <span class="opt-tag">(opcional)</span></label>
            <input type="text" id="capEquip" placeholder="Ex.: computador da unidade, Google Chrome" /></div>
          <div class="copy-bar">
            <button type="button" class="btn btn-primary" id="capImprimir">${icon('printer', 'sm')}Gerar termo (imprimir / PDF)</button>
            <button type="button" class="btn btn-secondary" id="capCopiar">${icon('copy', 'sm')}Copiar com formatação</button>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Conferir um arquivo</h2><p>Compare um arquivo com o hash registrado no termo, para provar que não foi alterado.</p></div></div>
        <div class="card-body">
          <div class="field"><label for="capHashRef">Hash SHA-256 registrado</label>
            <input type="text" id="capHashRef" class="mono" spellcheck="false" placeholder="64 caracteres" /></div>
          <div class="field"><label for="capHashArq">Arquivo</label><input type="file" id="capHashArq" /></div>
          <div id="capHashRes"></div>
        </div>
      </section>
    </div>`);

  const input = $('capArquivos');
  input.addEventListener('change', () => { capAdicionar([...input.files]); input.value = ''; });
  const drop = document.querySelector('.of-drop');
  ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); capAdicionar([...e.dataTransfer.files]); });
  $('capLista').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cap-rem]'); if (!b) return;
    CAP.arquivos.splice(Number(b.dataset.capRem), 1); capDesenhar();
  });
  $('capSalvarWb').addEventListener('click', () => {
    const urls = capUrls();
    if (!urls.length) return showToast('Informe ao menos um endereço válido (http ou https).');
    urls.slice(0, 5).forEach((u) => window.open('https://web.archive.org/save/' + u, '_blank', 'noopener'));
  });
  $('capBuscarWb').addEventListener('click', capBuscarWayback);
  $('capImprimir').addEventListener('click', () => { const t = capTermo(); if (t) OF.imprimir(t.titulo, t.html); });
  $('capCopiar').addEventListener('click', (e) => { const t = capTermo(); if (t) OF.copiarHtml(t.titulo, t.html, e.currentTarget); });
  const conferir = async () => {
    const f = $('capHashArq').files[0]; const ref = $('capHashRef').value.trim().toLowerCase();
    const out = $('capHashRes'); if (!f) return;
    out.innerHTML = `<p class="list-sub">${icon('loader-circle', 'spin')} Calculando…</p>`;
    const h = await OF.sha256(f);
    if (!ref) { out.innerHTML = `<p class="list-sub">Hash do arquivo: <span class="mono of-hash">${h}</span></p>`; return; }
    out.innerHTML = h === ref
      ? `<div class="callout ok">${icon('circle-check')}<span><strong>Confere.</strong> O arquivo é idêntico ao registrado.</span></div>`
      : `<div class="callout warn">${icon('triangle-alert')}<span><strong>Não confere.</strong> O arquivo foi alterado ou não é o mesmo.<br><span class="mono of-hash">${h}</span></span></div>`;
  };
  $('capHashArq').addEventListener('change', conferir);
  $('capHashRef').addEventListener('change', conferir);
}

function capUrls() {
  return $('capUrls').value.split(/\s+/).map((s) => s.trim()).filter((s) => /^https?:\/\/[^\s]+\.[^\s]+/i.test(s));
}

async function capAdicionar(files) {
  for (const f of files) {
    if (f.size > 800 * 1048576) { showToast(`${f.name}: arquivo acima de 800 MB; calcule o hash em um computador.`); continue; }
    const item = { nome: f.name, tamanho: f.size, tipo: f.type || 'desconhecido', modificado: f.lastModified ? new Date(f.lastModified) : null, hash: null };
    CAP.arquivos.push(item); capDesenhar();
    try { item.hash = await OF.sha256(f); } catch (e) { item.hash = 'erro ao calcular'; }
    capDesenhar();
  }
}

function capDesenhar() {
  const el = $('capLista'); if (!el) return;
  el.innerHTML = CAP.arquivos.length ? `<div class="list" style="margin-top:.75rem">${CAP.arquivos.map((a, i) => `
    <div class="list-item">
      <span class="grow">
        <div class="list-title">${esc(a.nome)}</div>
        <div class="list-sub">${OF.bytes(a.tamanho)} · ${esc(a.tipo)}${a.modificado ? ` · modificado em ${esc(OF.dataHora(a.modificado))}` : ''}</div>
        <div class="list-sub">SHA-256: ${a.hash ? `<span class="mono of-hash">${esc(a.hash)}</span>` : `${icon('loader-circle', 'spin')} calculando…`}</div>
      </span>
      <button type="button" class="icon-btn" data-cap-rem="${i}" aria-label="Remover ${esc(a.nome)}">${icon('trash-2', 'sm')}</button>
    </div>`).join('')}</div>` : '';
}

async function capBuscarWayback() {
  const urls = capUrls();
  if (!urls.length) return showToast('Informe ao menos um endereço válido (http ou https).');
  const el = $('capWb');
  el.innerHTML = `<p class="list-sub">${icon('loader-circle', 'spin')} Consultando o Internet Archive…</p>`;
  for (const u of urls.slice(0, 10)) {
    try {
      const r = await fetch('https://archive.org/wayback/available?url=' + encodeURIComponent(u), { signal: AbortSignal.timeout(20000) });
      const j = await r.json();
      const s = j?.archived_snapshots?.closest;
      CAP.arquivados[u] = s?.available ? { url: s.url.replace(/^http:/, 'https:'), quando: waybackData(s.timestamp) } : null;
    } catch (e) { CAP.arquivados[u] = undefined; }
  }
  el.innerHTML = `<div class="list" style="margin-top:.5rem">${urls.slice(0, 10).map((u) => {
    const a = CAP.arquivados[u];
    const antigo = a && Date.now() - a.quando.getTime() > 86400000;
    return `<div class="list-item"><span class="grow">
      <div class="list-title" style="word-break:break-all">${esc(u)}</div>
      <div class="list-sub">${a ? `Cópia de ${esc(OF.dataHora(a.quando))}${antigo ? ' — <strong>anterior a hoje</strong>: arquive de novo se precisar da versão atual' : ''} · <a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">abrir</a>`
        : a === null ? 'Nenhuma cópia encontrada ainda. Se acabou de arquivar, aguarde alguns minutos.' : 'Falha ao consultar o Internet Archive.'}</div>
    </span></div>`;
  }).join('')}</div>`;
}

function waybackData(ts) {
  const m = String(ts).match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
  return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(NaN);
}

function capTermo() {
  const urls = capUrls();
  const desc = $('capDescricao').value.trim();
  if (!urls.length && !CAP.arquivos.length) { showToast('Informe o endereço do conteúdo ou adicione os arquivos.'); return null; }
  if (CAP.arquivos.some((a) => !a.hash)) { showToast('Aguarde o cálculo dos hashes.'); return null; }
  const quando = $('capQuando').value ? new Date($('capQuando').value) : new Date();
  const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const u = profileUnit();
  const nome = $('capNome').value.trim() || '[nome]';
  const cargo = $('capCargo').value.trim() || '[cargo]';
  const proc = $('capProc').value.trim();
  const plat = $('capPlataforma').value.trim();
  const equip = $('capEquip').value.trim();
  const e = (s) => esc(s);
  const td = 'border:1px solid #000;padding:4px 6px;vertical-align:top;font-size:10pt';
  const P = (t) => `<p style="text-align:justify;margin:0 0 10pt">${t}</p>`;

  let html = P(`Aos ${e(OF.extenso(quando))}, às ${e(hora)}, ${u ? `na ${e(u.nome)}, ` : ''}eu, <strong>${e(nome)}</strong>, ${e(cargo)}, procedi à coleta e preservação de conteúdo digital disponível em fonte aberta${proc ? `, relacionado ao ${e(proc)}` : ''}, na forma a seguir descrita.`);
  if (urls.length) {
    html += P(`<strong>1. Origem do conteúdo.</strong> ${plat ? `${e(plat)}. ` : ''}Endereço(s) eletrônico(s) acessado(s):`);
    html += `<ul style="margin:0 0 10pt 18pt">${urls.map((x) => `<li style="word-break:break-all">${e(x)}</li>`).join('')}</ul>`;
  } else if (plat) {
    html += P(`<strong>1. Origem do conteúdo.</strong> ${e(plat)}.`);
  }
  if (desc) html += P(`<strong>2. Descrição.</strong> ${e(desc)}`);
  html += P(`<strong>3. Forma de coleta.</strong> ${e($('capMetodo').value)}${equip ? `, utilizando ${e(equip)}` : ''}.`);
  if (CAP.arquivos.length) {
    html += P(`<strong>4. Arquivos gerados e código de integridade.</strong> Para cada arquivo foi calculado o código hash pelo algoritmo SHA-256, que funciona como impressão digital do arquivo: qualquer alteração, por mínima que seja, produz código diferente, permitindo a verificação posterior da integridade.`);
    html += `<table style="width:100%;border-collapse:collapse;margin:0 0 10pt"><thead><tr>
      <th style="${td}">Nº</th><th style="${td}">Arquivo</th><th style="${td}">Tamanho</th><th style="${td}">SHA-256</th></tr></thead><tbody>
      ${CAP.arquivos.map((a, i) => `<tr><td style="${td}">${i + 1}</td><td style="${td};word-break:break-all">${e(a.nome)}</td><td style="${td};white-space:nowrap">${e(OF.bytes(a.tamanho))}</td><td style="${td};font-family:monospace;font-size:8.5pt;word-break:break-all">${e(a.hash)}</td></tr>`).join('')}
      </tbody></table>`;
  }
  const arq = urls.map((x) => [x, CAP.arquivados[x]]).filter(([, a]) => a);
  if (arq.length) {
    html += P(`<strong>5. Cópia independente.</strong> As páginas foram arquivadas no serviço público Internet Archive (Wayback Machine), que mantém cópia datada e acessível a terceiros:`);
    html += `<ul style="margin:0 0 10pt 18pt">${arq.map(([, a]) => `<li style="word-break:break-all">${e(a.url)} (cópia de ${e(OF.dataHora(a.quando))})</li>`).join('')}</ul>`;
  }
  html += P(`Os arquivos foram preservados em sua forma original, sem edição, e ficam à disposição da Autoridade Policial para juntada aos autos e eventual perícia, observado o disposto nos arts. 158-A a 158-F do Código de Processo Penal. Nada mais havendo, lavrei o presente termo.`);
  html += `<div style="margin-top:36pt;text-align:center;page-break-inside:avoid">________________________________________<br><strong>${e(nome)}</strong><br>${e(cargo)}</div>`;
  return { titulo: 'Termo de captura e preservação de conteúdo digital', html };
}

/* ============================================================
   2. PROVEDOR POR IP, DOMÍNIO OU E-MAIL
   ============================================================ */
const PROV = { ultimo: null };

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
async function obterJson(url, ms = 20000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { Accept: 'application/rdap+json, application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function renderProvedor() {
  setTitle('Provedor por IP, domínio ou e-mail', '/osint');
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
  try {
    if (t.tipo === 'ip') await provIP(t.valor, out);
    else await provDominio(t, out);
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
  const [rdap, info] = await Promise.allSettled([obterJson('https://rdap.org/ip/' + ip), obterJson(`https://ipinfo.io/${ip}/json`)]);
  if (rdap.status !== 'fulfilled') throw rdap.reason;
  const r = rdap.value; const inf = info.status === 'fulfilled' ? info.value : {};
  const ents = rdapEntidades(r);
  const tit = ents.find((x) => x.papeis.includes('registrant')) || ents.find((x) => x.papeis.includes('administrative')) || {};
  const abuso = ents.find((x) => x.papeis.includes('abuse') && x.email) || ents.find((x) => x.email) || {};
  const asn = (inf.org || '').match(/^AS(\d+)/)?.[1] || r.nicbr_autnum || '';
  const titNome = tit.nome || (inf.org || '').replace(/^AS\d+\s*/, '') || r.name || 'Não identificado';
  const doc = (tit.docs || []).join(', ');
  const v6 = ehIPv6(ip);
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
    obterJson((ehBr ? 'https://rdap.registro.br/domain/' : 'https://rdap.org/domain/') + dom),
    obterJson(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=A`),
    t.tipo === 'email' ? obterJson(`https://dns.google/resolve?name=${encodeURIComponent(dom)}&type=MX`) : Promise.resolve(null),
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
      const ri = await obterJson('https://rdap.org/ip/' + ips[0]);
      const ei = rdapEntidades(ri);
      const ti = ei.find((x) => x.papeis.includes('registrant')) || {};
      hospedagem = { nome: ti.nome || ri.name || '', doc: ti.docs.join(', '), abuso: (ei.find((x) => x.papeis.includes('abuse') && x.email) || {}).email || '' };
    } catch (e) { /* sem hospedagem */ }
  }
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
          <a class="btn btn-ghost btn-sm" href="#/osint/plataformas">${icon('gavel', 'sm')}Como requisitar às plataformas</a>
          ${ehBr ? `<a class="btn btn-ghost btn-sm" href="https://registro.br/tecnologia/ferramentas/whois/?search=${encodeURIComponent(dom)}" target="_blank" rel="noopener noreferrer">${icon('external-link', 'sm')}WHOIS no Registro.br</a>` : ''}
        </div>
      </div>
    </section>`;
}

/* ============================================================
   3. REQUISIÇÕES ÀS PLATAFORMAS
   ============================================================ */
const PLATAFORMAS = [
  { n: 'Meta — Facebook, Instagram, Messenger, Threads', portal: 'https://www.facebook.com/records/', guia: 'https://www.meta.com/safety/communities/law/guidelines/',
    obs: 'Portal exige e-mail institucional. Aceita preservação e pedido emergencial (risco de morte ou lesão grave). Conteúdo exige ordem judicial.' },
  { n: 'WhatsApp', portal: 'https://www.whatsapp.com/records/', guia: 'https://faq.whatsapp.com/444002211197967/',
    obs: 'Não armazena o conteúdo das mensagens. Fornece cadastro básico e registros de conexão. A preservação só alcança o que ainda não foi apagado: peça cedo.' },
  { n: 'Google — Gmail, YouTube, Android, Drive', portal: 'https://lers.google.com/', guia: 'https://policies.google.com/terms/information-requests',
    obs: 'Cadastro no LERS com e-mail institucional. Aceita preservação e pedido emergencial.' },
  { n: 'Apple — iCloud, Apple ID', portal: null, guia: 'https://www.apple.com/legal/privacy/law-enforcement-guidelines-outside-us.pdf',
    obs: 'Guia para autoridades fora dos EUA, com canais e tipos de dado disponíveis. iMessage e FaceTime têm criptografia de ponta a ponta.' },
  { n: 'Microsoft — Outlook/Hotmail, Skype, Xbox, OneDrive', portal: 'https://leportal.microsoft.com/', guia: null,
    obs: 'Portal para autoridades. Aceita preservação e emergência.' },
  { n: 'TikTok', portal: null, guia: 'https://www.tiktok.com/safety/en/tools-and-guides/tiktok-law-enforcement-guidelines',
    obs: 'O guia indica o canal de envio, inclusive para emergências.' },
  { n: 'X (Twitter)', portal: null, guia: 'https://help.x.com/en/rules-and-policies/x-law-enforcement-support',
    obs: 'O guia indica o formulário para autoridades, preservação e emergência.' },
  { n: 'Telegram', portal: null, guia: 'https://telegram.org/privacy#8-3-law-enforcement-authorities',
    obs: 'Sem portal público. Com ordem judicial válida contra suspeito de crime, pode informar IP e telefone. Canais e grupos públicos podem ser preservados por captura (veja a ferramenta de captura).' },
  { n: 'Discord', portal: null, guia: 'https://discord.com/safety/360044157931-working-with-law-enforcement',
    obs: 'O guia indica o canal de envio, preservação e emergência.' },
  { n: 'Snapchat', portal: 'https://less.snapchat.com/', guia: null, obs: 'Portal para autoridades (LESS). Conteúdo some rápido: preserve imediatamente.' },
  { n: 'Uber', portal: 'https://lert.uber.com/', guia: null, obs: 'Viagens, pagamento, motorista e passageiro. Aceita emergência.' },
  { n: 'Amazon', portal: 'https://ler.amazon.com/', guia: null, obs: 'Portal para acompanhar pedidos de autoridades.' },
  { n: 'Tinder, Hinge, OkCupid (Match Group)', portal: 'https://www.lert.matchgroup.com/', guia: null, obs: 'Portal único para os aplicativos do grupo. Útil em golpes do falso namoro.' },
  { n: 'Binance', portal: null, guia: 'https://www.binance.com/en/support/law-enforcement', obs: 'Dados de cliente e bloqueio de valores em cripto. Indique a carteira e o hash da transação.' },
];

const REGRAS_ACESSO = [
  ['Dados cadastrais (nome, filiação, endereço)', 'Requisição da autoridade policial', 'Art. 10, § 3º, Lei 12.965/2014; art. 2º, § 2º, Lei 12.830/2013; art. 11, Decreto 8.771/2016. Em organização criminosa: art. 15, Lei 12.850/2013; lavagem: art. 17-B, Lei 9.613/1998; crimes do art. 13-A do CPP (sequestro, tráfico de pessoas e outros).'],
  ['Registros de conexão (IP, data e hora)', 'Ordem judicial', 'Arts. 10, § 1º, e 22, Lei 12.965/2014. O provedor guarda por 1 ano (art. 13).'],
  ['Registros de acesso a aplicações', 'Ordem judicial', 'Arts. 15 e 22, Lei 12.965/2014. A aplicação guarda por 6 meses (art. 15).'],
  ['Preservação dos registros (sem entregar)', 'Requisição da autoridade policial', 'Arts. 13, § 2º, e 15, § 2º, Lei 12.965/2014. Pedir a ordem judicial em até 60 dias (art. 13, § 3º).'],
  ['Conteúdo de mensagens e arquivos', 'Ordem judicial', 'Art. 7º, III, e art. 10, § 2º, Lei 12.965/2014.'],
  ['Localização em tempo real (ERB) — tráfico de pessoas', 'Ordem judicial; sem resposta em 12 h, requisição direta', 'Art. 13-B do CPP, comunicando-se o juiz.'],
  ['Interceptação de comunicações', 'Ordem judicial', 'Lei 9.296/1996.'],
  ['Movimentação bancária e extratos', 'Ordem judicial', 'LC 105/2001 (sigilo bancário); bloqueios e informações via SISBAJUD.'],
];

function renderPlataformas() {
  setTitle('Requisições às plataformas', '/osint');
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Requisições às plataformas</h1>
        <p>Canais oficiais para autoridades, o que exige ordem judicial e o pedido de preservação para não perder dados enquanto a ordem é obtida.</p>
      </header>
      <div class="callout warn" style="margin-bottom:1rem">${icon('triangle-alert')}<span><strong>Preserve no primeiro dia.</strong> Plataformas apagam dados quando o usuário exclui a conta ou o conteúdo. O pedido de preservação não entrega nada, apenas congela os dados até chegar a ordem judicial.</span></div>

      <section class="section">
        <div class="section-head"><h2>Canais oficiais</h2><p>Endereços conferidos em dez/2026; podem mudar</p></div>
        <div class="list">${PLATAFORMAS.map((p) => `
          <div class="list-item of-plat">
            <span class="grow">
              <div class="list-title">${esc(p.n)}</div>
              <div class="list-sub">${esc(p.obs)}</div>
              <div class="copy-bar" style="margin-top:.4rem">
                ${p.portal ? `<a class="btn btn-secondary btn-sm" href="${esc(p.portal)}" target="_blank" rel="noopener noreferrer">${icon('external-link', 'sm')}Portal para autoridades</a>` : ''}
                ${p.guia ? `<a class="btn btn-ghost btn-sm" href="${esc(p.guia)}" target="_blank" rel="noopener noreferrer">${icon('book-open', 'sm')}Guia oficial</a>` : ''}
              </div>
            </span>
          </div>`).join('')}</div>
        <p class="list-sub" style="margin-top:.5rem">Operadoras de telefonia, bancos, fintechs e marketplaces brasileiros (Mercado Livre, iFood, 99 e outros) não divulgam portal público: envie ofício ao setor jurídico ou de atendimento a autoridades da empresa.</p>
      </section>

      <section class="section">
        <div class="section-head"><h2>O que pedir e com qual instrumento</h2></div>
        <div class="list">${REGRAS_ACESSO.map(([o, i, b]) => `
          <div class="list-item"><span class="grow">
            <div class="list-title">${esc(o)}</div>
            <div class="list-sub"><span class="pill ${/^Requisição/.test(i) ? 'ok' : ''}">${esc(i)}</span> ${esc(b)}</div>
          </span></div>`).join('')}</div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Gerar pedido</h2><p>Preservação, dados cadastrais ou emergência.</p></div></div>
        <div class="card-body">
          <div class="field"><span class="legend">Tipo</span>
            <div class="segmented" role="group" aria-label="Tipo de pedido" id="plTipo">
              <button type="button" data-tipo="preservacao" aria-pressed="true">Preservação</button>
              <button type="button" data-tipo="cadastro" aria-pressed="false">Dados cadastrais</button>
              <button type="button" data-tipo="emergencia" aria-pressed="false">Emergência</button>
            </div></div>
          <div class="form-grid">
            <div class="field"><label for="plEmpresa">Plataforma / empresa</label>
              <input type="text" id="plEmpresa" list="plEmpresas" placeholder="Ex.: Meta Platforms" />
              <datalist id="plEmpresas">${PLATAFORMAS.map((p) => `<option value="${esc(p.n.split(' — ')[0])}">`).join('')}</datalist></div>
            <div class="field"><label for="plProc">Procedimento</label><input type="text" id="plProc" placeholder="Ex.: IP nº 123/2026" /></div>
          </div>
          <div class="field"><label for="plContas">Identificação das contas <span class="opt-tag">(uma por linha: link do perfil, usuário, telefone com +55, e-mail, ID)</span></label>
            <textarea id="plContas" rows="3" spellcheck="false" placeholder="https://www.instagram.com/usuario/&#10;+55 11 91234-5678"></textarea></div>
          <div class="form-grid">
            <div class="field"><label for="plDe">Período de interesse — início</label><input type="date" id="plDe" /></div>
            <div class="field"><label for="plAte">Fim</label><input type="date" id="plAte" /></div>
          </div>
          <div class="field"><label for="plFato">Fato investigado (resumo)</label>
            <textarea id="plFato" rows="2" placeholder="Ex.: estelionato mediante perfil falso de venda de veículos"></textarea></div>
          <div class="field hidden" id="plRiscoCampo"><label for="plRisco">Risco iminente (emergência)</label>
            <textarea id="plRisco" rows="2" placeholder="Ex.: vítima desaparecida desde 08/12, com mensagens de despedida enviadas pela conta"></textarea></div>
          <button type="button" class="btn btn-primary" id="plGerar">${icon('file-text', 'sm')}Gerar texto</button>
        </div>
      </section>
      <div id="plSaida"></div>
    </div>`);
  let tipo = 'preservacao';
  $('plTipo').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tipo]'); if (!b) return;
    tipo = b.dataset.tipo;
    $('plTipo').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    $('plRiscoCampo').classList.toggle('hidden', tipo !== 'emergencia');
  });
  $('plGerar').addEventListener('click', () => {
    $('plSaida').innerHTML = OF.blocoTexto('plTexto', { preservacao: 'Pedido de preservação', cadastro: 'Requisição de dados cadastrais', emergencia: 'Pedido emergencial' }[tipo], plTexto(tipo),
      'Envie pelo portal ou canal oficial da plataforma. Revise os campos entre colchetes.');
    $('plSaida').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function plTexto(tipo) {
  const u = profileUnit();
  const cidade = u?.mun || '[cidade]';
  const emp = $('plEmpresa').value.trim() || '[plataforma]';
  const proc = $('plProc').value.trim() || '[procedimento nº ___]';
  const contas = $('plContas').value.split('\n').map((s) => s.trim()).filter(Boolean);
  const fato = $('plFato').value.trim() || '[descrever o fato]';
  const fmt = (d) => d ? d.split('-').reverse().join('/') : '';
  const periodo = $('plDe').value || $('plAte').value ? `de ${fmt($('plDe').value) || '[início]'} ${$('plAte').value ? `a ${fmt($('plAte').value)}` : 'até a presente data'}` : '[período]';
  const lista = contas.length ? contas.map((c) => `• ${c}`).join('\n') : '• [identificação da conta]';
  const cab = `OFÍCIO Nº ____/${new Date().getFullYear()}
${u?.nome || '[unidade]'} — Polícia Civil do Estado de São Paulo, Brasil

${cidade}, ${OF.extenso()}.

A(o) ${emp}
`;
  const rodape = `
Solicito que o(s) usuário(s) não seja(m) notificado(s) deste pedido, para não comprometer a investigação.

Contato: ${u?.nome || '[unidade]'}${u?.tel ? ` — tel. ${u.tel}` : ''} — [e-mail institucional]

[Nome]
Delegado(a) de Polícia`;

  if (tipo === 'preservacao') return `${cab}Assunto: Pedido de preservação de registros e dados — ${proc}

No interesse do ${proc}, que apura ${fato}, com fundamento no art. 13, § 2º, e no art. 15, § 2º, da Lei nº 12.965/2014 (Marco Civil da Internet), REQUEIRO a PRESERVAÇÃO, inclusive por prazo superior ao legal, dos dados cadastrais, registros de acesso (IP, data, hora, fuso e porta lógica) e conteúdo armazenado relativos às contas abaixo, no período ${periodo}:

${lista}

A ordem judicial de acesso será requerida no prazo de 60 (sessenta) dias, nos termos do art. 13, § 3º, da mesma lei. Nenhum dado precisa ser entregue neste momento.
${rodape}`;

  if (tipo === 'cadastro') return `${cab}Assunto: Requisição de dados cadastrais — ${proc}

No interesse do ${proc}, que apura ${fato}, com fundamento no art. 2º, § 2º, da Lei nº 12.830/2013, no art. 10, § 3º, da Lei nº 12.965/2014 e no art. 11 do Decreto nº 8.771/2016, REQUISITO, no prazo de 5 (cinco) dias, os dados cadastrais (qualificação pessoal, filiação, endereço, e-mails e telefones vinculados, data de criação da conta) das contas abaixo:

${lista}

Requisito, ainda, a preservação dos registros de acesso dessas contas no período ${periodo} (art. 15, § 2º, da Lei nº 12.965/2014), até a apresentação da ordem judicial correspondente.
${rodape}`;

  const risco = $('plRisco').value.trim() || '[descrever o risco concreto e atual]';
  return `${cab}Assunto: PEDIDO EMERGENCIAL — risco à vida ou à integridade física — ${proc}

Esta unidade policial investiga ${fato} (${proc}) e há RISCO IMINENTE DE MORTE OU LESÃO GRAVE: ${risco}

Solicito, em caráter emergencial, as informações disponíveis que permitam localizar a vítima ou o autor e evitar o dano, em especial: dados cadastrais, endereços IP e horários dos acessos mais recentes, telefones e e-mails vinculados e, se houver, dados de localização das contas abaixo:

${lista}

Solicito também a preservação de todos os dados das contas (art. 13, § 2º, e art. 15, § 2º, da Lei nº 12.965/2014). As providências judiciais cabíveis serão adotadas em seguida.
${rodape}`;
}

/* ============================================================
   4. METADADOS DE FOTO E VÍDEO
   ============================================================ */
let _exifrPromise = null;
function carregarExifr() {
  if (window.exifr) return Promise.resolve(window.exifr);
  _exifrPromise ??= new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = 'vendor/exifr-7.1.3.umd.js';
    s.onload = () => ok(window.exifr); s.onerror = () => falha(new Error('Não foi possível carregar o leitor de metadados.'));
    document.head.appendChild(s);
  });
  return _exifrPromise;
}

function renderMetadados() {
  setTitle('Metadados de foto e vídeo', '/osint');
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Metadados de foto e vídeo</h1>
        <p>Lê data e hora originais, aparelho, programa de edição e coordenadas de GPS gravados no arquivo.</p>
      </header>
      <div class="callout" style="margin-bottom:1rem">${icon('info')}<span>A leitura é feita <strong>no seu aparelho</strong>; o arquivo não é enviado a nenhum servidor. Fotos e vídeos que passaram por WhatsApp, Instagram, Facebook ou X normalmente chegam <strong>sem metadados</strong>: peça à vítima o arquivo original (no WhatsApp, enviado como “documento”) ou o próprio aparelho.</span></div>
      <section class="card"><div class="card-body">
        <label class="of-drop" for="mdArquivos">${icon('image')}<span><strong>Escolher fotos ou vídeos</strong> ou arrastar para cá</span>
          <input type="file" id="mdArquivos" multiple accept="image/*,video/*,.heic,.heif,.dng,.mov,.mp4" /></label>
      </div></section>
      <div id="mdResultado"></div>
    </div>`);
  const input = $('mdArquivos');
  const processar = async (files) => {
    const out = $('mdResultado');
    out.innerHTML = `<div class="empty">${icon('loader-circle', 'spin')}Lendo arquivos…</div>`;
    let exifr = null;
    try { exifr = await carregarExifr(); } catch (e) { /* segue só com vídeos e hash */ }
    const blocos = [];
    for (const f of files) blocos.push(await mdAnalisar(f, exifr));
    out.innerHTML = blocos.map((b) => b.html).join('');
    S.mdRelatorios = blocos.map((b) => b.texto);
    out.insertAdjacentHTML('beforeend', `<div class="copy-bar"><button type="button" class="btn btn-secondary" id="mdCopiar">${icon('copy', 'sm')}Copiar relatório</button>
      <button type="button" class="btn btn-ghost" id="mdImprimir">${icon('printer', 'sm')}Imprimir relatório</button></div>`);
    $('mdCopiar').addEventListener('click', (e) => OF.copiarTexto(S.mdRelatorios.join('\n\n'), e.currentTarget));
    $('mdImprimir').addEventListener('click', () => OF.imprimir('Relatório de análise de metadados',
      `<p style="margin:0 0 10pt">Análise realizada em ${esc(OF.dataHora(new Date()))} por ${esc(OF.assinatura().nome || '[nome]')}, ${esc(OF.assinatura().cargo || '[cargo]')}, com leitura local dos arquivos (sem envio a terceiros).</p>`
      + S.mdRelatorios.map((t) => `<pre style="white-space:pre-wrap;font-family:Arial,sans-serif;font-size:10pt;border:1px solid #000;padding:6pt;margin:0 0 10pt">${esc(t)}</pre>`).join('')));
  };
  input.addEventListener('change', () => { if (input.files.length) processar([...input.files]); input.value = ''; });
  const drop = document.querySelector('.of-drop');
  ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); processar([...e.dataTransfer.files]); });
}

/** Lê metadados de vídeo MP4/MOV: data de criação (mvhd) e local/data da Apple (ISO 6709). */
async function mdVideo(file) {
  const r = {};
  const trecho = 6 * 1048576;
  const partes = file.size <= trecho * 2 ? [file] : [file.slice(0, trecho), file.slice(file.size - trecho)];
  for (const parte of partes) {
    const buf = new Uint8Array(await parte.arrayBuffer());
    for (let i = 4; i < buf.length - 32; i++) {
      if (buf[i] === 0x6d && buf[i + 1] === 0x76 && buf[i + 2] === 0x68 && buf[i + 3] === 0x64 && !r.criacao) { // 'mvhd'
        const v = buf[i + 4];
        const dv = new DataView(buf.buffer, buf.byteOffset + i + 8);
        const seg = v === 1 ? Number(dv.getBigUint64(0)) : dv.getUint32(0);
        if (seg > 0) {
          const d = new Date(Date.UTC(1904, 0, 1) + seg * 1000);
          if (d.getUTCFullYear() > 1990 && d.getUTCFullYear() < 2100) r.criacao = d;
        }
      }
    }
    const txt = new TextDecoder('latin1').decode(buf);
    const loc = txt.match(/([+-]\d{1,2}\.\d{3,})([+-]\d{1,3}\.\d{3,})([+-]\d+(?:\.\d+)?)?\//);
    if (loc && !r.lat) { r.lat = parseFloat(loc[1]); r.lon = parseFloat(loc[2]); }
    const cd = txt.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{4}/);
    if (cd && !r.dataApple) r.dataApple = cd[0];
    const mk = txt.match(/com\.apple\.quicktime\.model[\s\S]{0,200}?(iPhone[ \w,]{0,20})/);
    if (mk && !r.modelo) r.modelo = mk[1].trim();
    const sw = txt.match(/com\.apple\.quicktime\.software[\s\S]{0,120}?(\d{1,2}\.\d(?:\.\d)?)/);
    if (sw && !r.software) r.software = 'iOS ' + sw[1];
  }
  return r;
}

async function mdAnalisar(file, exifr) {
  const hash = await OF.sha256(file).catch(() => '');
  const ehVideo = /^video\//.test(file.type) || /\.(mp4|mov|m4v|3gp)$/i.test(file.name);
  let d = {};
  if (ehVideo) {
    const v = await mdVideo(file).catch(() => ({}));
    d = { criacao: v.criacao, dataApple: v.dataApple, modelo: v.modelo, software: v.software, lat: v.lat, lon: v.lon };
  } else if (exifr) {
    try {
      const m = await exifr.parse(file, { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: false, mergeOutput: true, reviveValues: false }) || {};
      const gps = await exifr.gps(file).catch(() => null);
      d = {
        original: m.DateTimeOriginal, digitalizada: m.CreateDate, modificada: m.ModifyDate, fuso: m.OffsetTimeOriginal || m.OffsetTime,
        marca: m.Make, modelo: m.Model, lente: m.LensModel, software: m.Software || m.CreatorTool, autor: m.Artist || m.Creator,
        largura: m.ExifImageWidth || m.ImageWidth, altura: m.ExifImageHeight || m.ImageHeight,
        lat: gps?.latitude, lon: gps?.longitude, altitude: m.GPSAltitude, gpsData: m.GPSDateStamp ? `${String(m.GPSDateStamp).split(':').reverse().join('/')} ${Array.isArray(m.GPSTimeStamp) ? m.GPSTimeStamp.map((n) => String(Math.floor(n)).padStart(2, '0')).join(':') : ''} UTC` : '',
      };
    } catch (e) { d = { erro: 'Formato não suportado ou arquivo sem metadados legíveis.' }; }
  }
  const fmtExif = (s) => {
    if (!s) return '';
    const m = String(s).match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : String(s);
  };
  const temGps = typeof d.lat === 'number' && typeof d.lon === 'number' && !isNaN(d.lat) && !(d.lat === 0 && d.lon === 0);
  const coord = temGps ? `${d.lat.toFixed(6)}, ${d.lon.toFixed(6)}` : '';
  const editado = d.software && /photoshop|lightroom|gimp|snapseed|picsart|canva|facetune|meitu|vsco|whatsapp|instagram/i.test(d.software);
  const campos = [
    ['Data e hora originais', fmtExif(d.original) + (d.original && d.fuso ? ` (UTC${d.fuso})` : d.original ? ' (relógio do aparelho, sem fuso)' : '')],
    ['Data de digitalização', fmtExif(d.digitalizada)],
    ['Última modificação', fmtExif(d.modificada)],
    ['Criação do vídeo', d.criacao ? `${utcTexto(d.criacao)} — ${OF.dataHora(d.criacao)} (Brasília)` : ''],
    ['Data gravada pelo iPhone', d.dataApple || ''],
    ['Aparelho', [d.marca, d.modelo].filter(Boolean).join(' ')],
    ['Lente', d.lente || ''],
    ['Software', d.software || ''],
    ['Autor', d.autor || ''],
    ['Dimensões', d.largura && d.altura ? `${d.largura} × ${d.altura} px` : ''],
    ['Coordenadas GPS', coord],
    ['Altitude', typeof d.altitude === 'number' ? `${d.altitude.toFixed(0)} m` : ''],
    ['Data e hora do GPS', d.gpsData || ''],
  ].filter(([, v]) => v);
  const vazio = !campos.length;
  const texto = [`Arquivo: ${file.name}`, `Tamanho: ${OF.bytes(file.size)} — tipo: ${file.type || 'desconhecido'}`, `SHA-256: ${hash}`,
    ...(vazio ? ['Metadados: nenhum encontrado (provavelmente removidos por aplicativo de mensagem ou rede social).'] : campos.map(([k, v]) => `${k}: ${v}`)),
    ...(temGps ? [`Mapa: https://www.google.com/maps?q=${d.lat},${d.lon}`] : [])].join('\n');
  const html = `
    <section class="card">
      <div class="card-head"><div><h2 style="word-break:break-all">${esc(file.name)}</h2><p>${OF.bytes(file.size)} · ${esc(file.type || 'tipo desconhecido')}</p></div></div>
      <div class="card-body">
        ${vazio ? `<div class="callout warn">${icon('triangle-alert')}<span>${esc(d.erro || 'Nenhum metadado encontrado. O arquivo provavelmente passou por aplicativo de mensagem ou rede social, que apagam esses dados.')}</span></div>` : linhasKV(campos.map(([k, v]) => [k, esc(v)]))}
        ${temGps ? `<div class="copy-bar">
            <a class="btn btn-secondary btn-sm" href="https://www.google.com/maps?q=${d.lat},${d.lon}" target="_blank" rel="noopener noreferrer">${icon('map-pin', 'sm')}Ver no Google Maps</a>
            <a class="btn btn-ghost btn-sm" href="https://www.openstreetmap.org/?mlat=${d.lat}&mlon=${d.lon}#map=18/${d.lat}/${d.lon}" target="_blank" rel="noopener noreferrer">${icon('external-link', 'sm')}OpenStreetMap</a>
          </div>` : ''}
        ${editado ? `<div class="callout warn" style="margin-top:.75rem">${icon('triangle-alert')}<span>O campo “Software” indica edição ou reprocessamento (${esc(d.software)}). Datas e conteúdo podem não ser os originais.</span></div>` : ''}
        ${d.original && d.modificada && d.original !== d.modificada ? `<div class="callout" style="margin-top:.75rem">${icon('info')}<span>A data de modificação difere da original: o arquivo pode ter sido editado ou girado depois de tirado.</span></div>` : ''}
        <p class="list-sub" style="margin-top:.6rem">SHA-256: <span class="mono of-hash">${esc(hash)}</span></p>
      </div>
    </section>`;
  return { html, texto };
}
