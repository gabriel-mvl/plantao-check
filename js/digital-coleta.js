/* ============================================================
   PLANTÃO CHECK — Coleta em redes sociais
   1. Ferramentas de coleta do "Manual de Investigação Digital"
      (extensões de Guilherme Caselli): só links para os repositórios
      oficiais; o código delas não é copiado.
   2. Conferência de integridade das exportações (SHA-256 / SHA-512),
      comparando com o arquivo SHA256SUMS gerado pela ferramenta.
   3. Cruzamento de relações: perfis em comum entre listas de amigos,
      seguidores ou membros exportadas em JSON ou CSV.
   Tudo roda no aparelho: nenhum arquivo sai do navegador.
   ============================================================ */

const CL = { arquivos: [], listas: [] };

const CL_REPO = 'https://github.com/manualdeinvestigacaodigital/';
const CL_FERRAMENTAS = [
  { rede: 'Facebook', nome: 'Raspador de relações e postagens', repo: 'Facebook-raspador-completo-de-dados-relacoes-e-postagem', tipo: 'Extensão do Chrome', coleta: 'Amigos, seguindo e seguidores do perfil; postagem aberta com comentários, reações e reels; exporta HTML, JSON, CSV e XLSX.', login: true },
  { rede: 'Facebook', nome: 'Raspador de amigos', repo: 'Raspador-dados-amigos-facebook', tipo: 'Extensão do Chrome', coleta: 'Lista de amigos, seguidores ou seguindo, com foto, bio, links, contatos e localização exibidos no perfil.', login: true },
  { rede: 'Facebook', nome: 'Raspador de postagens e mensagens', repo: 'facebook-raspador-de-dados-web-scraper', tipo: 'Extensão do Chrome', coleta: 'Metadados de postagens, mídia, comentários e interações da página aberta.', login: true },
  { rede: 'Instagram', nome: 'Raspador de seguidores e seguindo', repo: 'Raspador-dados-amigos-instagram', tipo: 'Extensão do Chrome', coleta: 'Seguidores ou seguindo, com enriquecimento do perfil, fotos em alta resolução, relatório HTML e hashes SHA-256 das exportações.', login: true },
  { rede: 'TikTok', nome: 'Raspador de dados e mensagens', repo: 'Raspador-webscraper-dados-mensagens-Tiktok', tipo: 'Extensão do Chrome ou bookmarklet', coleta: 'Metadados do vídeo, dados internos da página, mídia, comentários e interações.', login: false },
  { rede: 'Telegram', nome: 'Ferramenta completa de raspagem', repo: 'Telegram-ferramenta-completa-de-raspagem-de-dados-scraping-tool', tipo: 'Programa Node.js local', coleta: 'Chats, grupos e canais: busca de entidades, membros, mensagens e mídias, com exportação verificável. Exige login de uma conta do Telegram e chaves da API (api_id/api_hash).', login: true },
];

function renderColeta() {
  setTitle('Coleta em redes sociais');
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Coleta em redes sociais</h1>
        <p>Ferramentas para coletar listas de amigos, seguidores, postagens e mensagens públicas, conferir a integridade das exportações e cruzar as relações entre perfis.</p>
      </header>

      <section class="card">
        <div class="card-head"><div><h2>Ferramentas de coleta</h2><p>Do <em>Manual de Investigação Digital</em>, de Guilherme Caselli. Instalam-se no computador e rodam no seu navegador.</p></div></div>
        <div class="card-body">
          <div class="list">
            ${CL_FERRAMENTAS.map((f) => `
              <a class="list-item" href="${CL_REPO}${f.repo}" target="_blank" rel="noopener noreferrer">
                <div class="grow"><div class="list-title">${esc(f.rede)} — ${esc(f.nome)}</div>
                  <div class="list-sub">${esc(f.coleta)}</div>
                  <div class="list-sub"><strong>${esc(f.tipo)}</strong>${f.login ? ' · exige estar logado na rede' : ''}</div></div>
                ${icon('external-link', 'sm')}
              </a>`).join('')}
          </div>
          <details style="margin-top:.75rem"><summary>Como instalar uma extensão</summary>
            <ol class="list-sub" style="line-height:1.7;margin:.5rem 0 0 1.1rem">
              <li>No repositório, clique em <strong>Code → Download ZIP</strong> e extraia o arquivo.</li>
              <li>No Chrome, abra <span class="mono">chrome://extensions</span> e ligue o <strong>Modo do desenvolvedor</strong>.</li>
              <li>Clique em <strong>Carregar sem compactação</strong> e escolha a pasta que contém o arquivo <span class="mono">manifest.json</span>.</li>
              <li>Abra o perfil ou a postagem na rede social e use o ícone da extensão. O passo a passo de cada ferramenta está no README do repositório.</li>
            </ol>
          </details>
          <div class="callout warn" style="margin-top:.75rem">${icon('triangle-alert')}<span>
            Use <strong>perfil funcional</strong>, nunca a conta pessoal, e não interaja com o alvo. Colete só o que a conta enxerga como qualquer usuário: conteúdo restrito, mensagens privadas e dados cadastrais exigem requisição à plataforma ou ordem judicial. Guarde os arquivos originais exportados e confira os hashes abaixo antes de juntar ao procedimento. A raspagem pode violar os termos de uso da rede e levar ao bloqueio do perfil.</span></div>
          <p class="list-sub" style="margin-top:.5rem">As ferramentas são de autoria de Guilherme Caselli e distribuídas pelo autor para fins educacionais, de pesquisa e de investigação digital. O PlantãoCheck não as hospeda, não as modifica e não responde por elas.</p>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Conferir integridade das exportações</h2><p>Calcula SHA-256 e SHA-512 de cada arquivo e compara com o <span class="mono">SHA256SUMS</span> ou o manifesto gerado pela ferramenta.</p></div></div>
        <div class="card-body">
          <label class="of-drop" for="clHashes">${icon('hash')}<span><strong>Escolher os arquivos exportados</strong> (inclua o SHA256SUMS ou manifesto, se houver) ou arrastar para cá</span>
            <input type="file" id="clHashes" multiple /></label>
          <div id="clHashRes"></div>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div><h2>Cruzar relações</h2><p>Perfis em comum entre duas ou mais listas de amigos, seguidores ou membros (JSON ou CSV exportados pelas ferramentas).</p></div></div>
        <div class="card-body">
          <label class="of-drop" for="clListas">${icon('git-compare')}<span><strong>Escolher as listas</strong> (uma por perfil-alvo) ou arrastar para cá</span>
            <input type="file" id="clListas" multiple accept=".json,.csv,.txt,application/json,text/csv" /></label>
          <div id="clCruzRes"></div>
        </div>
      </section>
      <p class="list-sub" style="text-align:center">Os arquivos são lidos só no seu aparelho; nada é enviado a servidor.</p>
    </div>`);
  const h = $('clHashes'), l = $('clListas');
  h.addEventListener('change', () => { if (h.files.length) clHashes([...h.files]); h.value = ''; });
  l.addEventListener('change', () => { if (l.files.length) clListas([...l.files]); l.value = ''; });
  const drops = document.querySelectorAll('.of-drop');
  ligarDrop(drops[0], clHashes);
  ligarDrop(drops[1], clListas);
  if (CL.arquivos.length) clDesenharHashes();
  if (CL.listas.length) clDesenharCruzamento();
}

/* ── Integridade ───────────────────────────────────────────── */
async function clDigest(f, alg) {
  const h = await crypto.subtle.digest(alg, await f.arrayBuffer());
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Lê hashes declarados: formato sha256sum ("hash  nome") ou JSON com hash e nome em qualquer nível. */
function clLerDeclarados(texto) {
  const decl = new Map();
  for (const linha of texto.split(/\r?\n/)) {
    const m = linha.trim().match(/^([a-f0-9]{64}|[a-f0-9]{128})\s+\*?(.+)$/i);
    if (m) decl.set(m[2].trim().split(/[\\/]/).pop(), m[1].toLowerCase());
  }
  if (decl.size) return decl;
  try {
    const andar = (o) => {
      if (Array.isArray(o)) return o.forEach(andar);
      if (!o || typeof o !== 'object') return;
      const nome = o.filename || o.file || o.name || o.arquivo || o.path;
      const hash = o.sha256 || o.sha_256 || o.hash_sha256 || o.hash || o.sha512;
      if (typeof nome === 'string' && typeof hash === 'string' && /^[a-f0-9]{64}([a-f0-9]{64})?$/i.test(hash)) decl.set(nome.split(/[\\/]/).pop(), hash.toLowerCase());
      Object.values(o).forEach(andar);
    };
    andar(JSON.parse(texto));
  } catch (e) { /* não é JSON */ }
  return decl;
}

async function clHashes(files) {
  for (const f of files) {
    if (f.size > 800 * 1048576) { showToast(`${f.name}: acima de 800 MB; calcule o hash em um computador.`); continue; }
    const a = { nome: f.name, tamanho: f.size, sha256: null, sha512: null, decl: null };
    CL.arquivos = CL.arquivos.filter((x) => x.nome !== f.name);
    CL.arquivos.push(a);
    if (f.size < 5 * 1048576 && /sums|manifest|sha256|hash/i.test(f.name)) a.decl = clLerDeclarados(await f.text());
  }
  clDesenharHashes();
  for (const f of files) {
    const a = CL.arquivos.find((x) => x.nome === f.name);
    if (!a || a.sha256) continue;
    try { a.sha256 = await clDigest(f, 'SHA-256'); a.sha512 = await clDigest(f, 'SHA-512'); } catch (e) { a.sha256 = 'erro'; }
    clDesenharHashes();
  }
}

function clConferencia() {
  const decl = new Map();
  CL.arquivos.forEach((a) => a.decl?.forEach((h, n) => decl.set(n, { hash: h, origem: a.nome })));
  return CL.arquivos.map((a) => {
    const d = decl.get(a.nome);
    let st = 'sem';
    if (d && a.sha256) st = d.hash === a.sha256 || d.hash === a.sha512 ? 'ok' : 'div';
    return { ...a, declarado: d, status: a.decl?.size ? 'lista' : st };
  }).concat([...decl].filter(([n]) => !CL.arquivos.some((a) => a.nome === n)).map(([n, d]) => ({ nome: n, ausente: true, declarado: d, status: 'ausente' })));
}

const CL_ST = {
  ok: ['circle-check', 'Confere com o hash declarado'],
  div: ['triangle-alert', 'DIVERGENTE: o arquivo foi alterado ou não é o original'],
  sem: ['info', 'Sem hash declarado para comparar'],
  lista: ['list-checks', 'Lista de hashes da ferramenta'],
  ausente: ['triangle-alert', 'Declarado na lista, mas não foi enviado'],
};

function clDesenharHashes() {
  const el = $('clHashRes'); if (!el) return;
  if (!CL.arquivos.length) { el.innerHTML = ''; return; }
  const linhas = clConferencia();
  const n = (s) => linhas.filter((x) => x.status === s).length;
  const calculando = CL.arquivos.some((a) => !a.sha256);
  el.innerHTML = `
    <div class="callout ${n('div') ? 'danger' : n('ok') ? '' : 'warn'}" style="margin-top:.75rem">${icon(n('div') ? 'triangle-alert' : 'shield-check')}<span>
      ${n('ok')} conferem${n('div') ? `, <strong>${n('div')} divergente(s)</strong>` : ''}${n('ausente') ? `, ${n('ausente')} declarado(s) e não enviado(s)` : ''}${n('sem') ? `, ${n('sem')} sem hash declarado` : ''}.
      ${!CL.arquivos.some((a) => a.decl?.size) ? ' Envie também o arquivo SHA256SUMS ou o manifesto gerado pela ferramenta para comparar.' : ''}</span></div>
    <div class="list" style="margin-top:.5rem">
      ${linhas.map((a) => `<div class="list-item">${icon(CL_ST[a.status][0])}<div class="grow">
        <div class="list-title" style="word-break:break-all">${esc(a.nome)}</div>
        <div class="list-sub">${esc(CL_ST[a.status][1])}${a.tamanho != null ? ' · ' + OF.bytes(a.tamanho) : ''}</div>
        ${a.ausente ? '' : `<div class="list-sub">SHA-256: ${a.sha256 ? `<span class="mono of-hash">${esc(a.sha256)}</span>` : `${icon('loader-circle', 'sm spin')} calculando…`}</div>`}
        ${a.status === 'div' ? `<div class="list-sub">Declarado: <span class="mono of-hash">${esc(a.declarado.hash)}</span></div>` : ''}
      </div></div>`).join('')}
    </div>
    <div class="copy-bar">
      <button type="button" class="btn btn-primary btn-sm" id="clCertidao" ${calculando ? 'disabled' : ''}>${icon('printer', 'sm')}Certidão de verificação</button>
      <button type="button" class="btn btn-secondary btn-sm" id="clSums" ${calculando ? 'disabled' : ''}>${icon('file-check', 'sm')}Baixar SHA256SUMS</button>
      <button type="button" class="btn btn-secondary btn-sm" id="clLimparH">${icon('trash-2', 'sm')}Limpar</button>
    </div>`;
  $('clLimparH').addEventListener('click', () => { CL.arquivos = []; clDesenharHashes(); });
  $('clSums').addEventListener('click', () => baixarTexto('SHA256SUMS-conferencia.txt', CL.arquivos.filter((a) => a.sha256).map((a) => `${a.sha256}  ${a.nome}`).join('\n') + '\n'));
  $('clCertidao').addEventListener('click', clCertidao);
}

function clAssinatura() {
  const a = OF.assinatura();
  return `<div style="margin-top:28pt;text-align:center;page-break-inside:avoid">________________________________<br><strong>${esc(a.nome || '[nome]')}</strong><br>${esc(a.cargo || '[cargo]')}</div>`;
}

function clCertidao() {
  const linhas = clConferencia(), u = profileUnit();
  const td = 'border:1px solid #000;padding:3pt 5pt;font-size:9.5pt;vertical-align:top';
  const situ = { ok: 'Confere', div: 'DIVERGENTE', sem: 'Sem hash declarado', lista: 'Lista de hashes', ausente: 'Não apresentado' };
  const corpo = `
    <p style="text-align:justify">Certifico que, em ${esc(OF.dataHora(new Date()))}, ${u?.nome ? 'nesta unidade (' + esc(u.nome) + '), ' : ''}foram calculados os códigos de integridade (hash SHA-256 e SHA-512) dos arquivos abaixo, exportados por ferramenta de coleta de dados de rede social, e comparados com os hashes declarados pela própria ferramenta no momento da exportação, com o seguinte resultado:</p>
    <table style="border-collapse:collapse;width:100%;margin:6pt 0 10pt">
      <tr><th style="${td}">#</th><th style="${td}">Arquivo</th><th style="${td}">Tamanho</th><th style="${td}">SHA-256 / SHA-512</th><th style="${td}">Situação</th></tr>
      ${linhas.map((a, i) => `<tr><td style="${td}">${i + 1}</td><td style="${td};word-break:break-all">${esc(a.nome)}</td><td style="${td};white-space:nowrap">${a.tamanho != null ? OF.bytes(a.tamanho) : '—'}</td>
        <td style="${td};font-family:monospace;font-size:7.5pt;word-break:break-all">${a.sha256 ? esc(a.sha256) + '<br>' + esc(a.sha512 || '') : '—'}</td><td style="${td}">${situ[a.status]}</td></tr>`).join('')}
    </table>
    <p style="text-align:justify">Arquivo que "confere" é idêntico, bit a bit, ao exportado pela ferramenta. Arquivo "divergente" foi alterado depois da exportação ou não corresponde ao original. O cálculo foi feito no próprio navegador, sem envio dos arquivos a terceiros, e pode ser repetido com qualquer programa de hash (por exemplo, <span style="font-family:monospace">sha256sum</span> ou <span style="font-family:monospace">certutil -hashfile arquivo SHA256</span>), para a cadeia de custódia (arts. 158-A a 158-F do CPP).</p>
    ${clAssinatura()}`;
  OF.imprimir('Certidão de verificação de integridade de arquivos', corpo);
}

/* ── Cruzamento de relações ────────────────────────────────── */
const CL_REDES = { fb: 'Facebook', ig: 'Instagram', tt: 'TikTok', tg: 'Telegram', x: 'X/Twitter', u: '' };

/** Chave do perfil a partir de URL, usuário ou id. */
function clChave(o, redePadrao) {
  // nomes de campo sem caixa, acento, espaço ou sublinhado: "Profile URL" = profile_url = profileUrl
  const norm = (k) => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_-]+/g, '');
  const campos = new Map(Object.entries(o).filter(([, v]) => v != null && typeof v !== 'object').map(([k, v]) => [norm(k), String(v).trim()]));
  const val = (...ks) => { for (const k of ks) { const v = campos.get(k); if (v) return v; } return ''; };
  const url = val('profileurl', 'perfilurl', 'urlperfil', 'linkperfil', 'url', 'href', 'sourcehref', 'link', 'perfil', 'profile', 'profilelink');
  const usuario = val('username', 'usuario', 'nomedeusuario', 'user', 'handle', 'screenname').replace(/^@+/, '');
  const id = val('profileid', 'userid', 'idperfil', 'pk', 'id');
  const nome = val('fullname', 'nomecompleto', 'name', 'nome', 'displayname', 'title', 'firstname');
  let chave = '', rede = redePadrao, link = /^https?:\/\//i.test(url) ? url : '';
  if (link) {
    try {
      const u = new URL(link), host = u.hostname.replace(/^(www|m|web|mobile)\./, ''), p = u.pathname.split('/').filter(Boolean);
      if (/facebook\.com$|fb\.com$/.test(host)) {
        rede = 'fb';
        const fid = u.searchParams.get('id');
        if (fid) chave = 'fb:' + fid;
        else if (p[0] === 'people' && p[2]) chave = 'fb:' + p[2];
        else if (p[0] && !['groups', 'watch', 'photo', 'photo.php', 'story.php', 'reel', 'events', 'hashtag'].includes(p[0])) chave = 'fb:' + p[0].toLowerCase();
      } else if (/instagram\.com$/.test(host) && p[0] && !['p', 'reel', 'stories', 'explore'].includes(p[0])) { rede = 'ig'; chave = 'ig:' + p[0].toLowerCase(); }
      else if (/tiktok\.com$/.test(host) && /^@/.test(p[0] || '')) { rede = 'tt'; chave = 'tt:' + p[0].slice(1).toLowerCase(); }
      else if (/^(t\.me|telegram\.me)$/.test(host) && p[0]) { rede = 'tg'; chave = 'tg:' + p[0].toLowerCase(); }
      else if (/^(x|twitter)\.com$/.test(host) && p[0]) { rede = 'x'; chave = 'x:' + p[0].toLowerCase(); }
    } catch (e) { /* URL inválida */ }
  }
  if (!chave && usuario && /^[\p{L}\p{N}._-]{1,60}$/u.test(usuario)) chave = (rede || 'u') + ':' + usuario.toLowerCase();
  if (!chave && id && /^\d{4,}$/.test(id) && rede) chave = rede + ':' + id;
  if (!chave) return null;
  if (!link) {
    const [r, s] = chave.split(':');
    link = { fb: /^\d+$/.test(s) ? `https://www.facebook.com/profile.php?id=${s}` : `https://www.facebook.com/${s}`, ig: `https://www.instagram.com/${s}/`, tt: `https://www.tiktok.com/@${s}`, tg: /^\d+$/.test(s) ? '' : `https://t.me/${s}`, x: `https://x.com/${s}` }[r] || '';
  }
  return { chave, rede, nome, usuario, link };
}

function clRedeDoTexto(t) {
  const c = (re) => (t.match(re) || []).length;
  const n = { fb: c(/facebook\.com/g), ig: c(/instagram\.com/g), tt: c(/tiktok\.com/g), tg: c(/t\.me\/|telegram/gi) };
  const [r, q] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return q ? r : '';
}

function clCsv(texto) {
  const sep = (texto.split('\n')[0].match(/;/g) || []).length > (texto.split('\n')[0].match(/,/g) || []).length ? ';' : (texto.split('\n')[0].includes('\t') ? '\t' : ',');
  const linhas = []; let campo = '', linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) { if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (ch === '"') aspas = false; else campo += ch; }
    else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && texto[i + 1] === '\n') i++; linha.push(campo); linhas.push(linha); linha = []; campo = ''; }
    else campo += ch;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const cab = (linhas.shift() || []).map((h) => h.replace(/^\uFEFF/, '').trim());
  return linhas.filter((l) => l.some((c) => c.trim())).map((l) => Object.fromEntries(cab.map((h, i) => [h, l[i] ?? ''])));
}

/** Extrai perfis de um JSON qualquer: junta os vetores de objetos em que a maioria dos itens identifica um perfil. */
function clPerfisJson(dados, rede) {
  const achados = [];
  const andar = (o, prof) => {
    if (prof > 8 || !o || typeof o !== 'object') return;
    if (Array.isArray(o)) {
      const objs = o.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
      if (objs.length) {
        const ps = objs.map((x) => clChave(x, rede)).filter(Boolean);
        if (ps.length >= Math.max(1, objs.length * 0.6)) achados.push(...ps);
      }
      o.forEach((x) => andar(x, prof + 1));
    } else Object.values(o).forEach((x) => andar(x, prof + 1));
  };
  andar(dados, 0);
  return achados;
}

async function clListas(files) {
  for (const f of files) {
    if (f.size > 60 * 1048576) { showToast(`${f.name}: arquivo grande demais para cruzar no navegador.`); continue; }
    if (/\.xlsx?$/i.test(f.name)) { showToast(`${f.name}: use a exportação em JSON ou CSV da ferramenta.`); continue; }
    try {
      const texto = await f.text(), rede = clRedeDoTexto(texto.slice(0, 2_000_000));
      let perfis = [];
      const t = texto.trim();
      if (/^[[{]/.test(t)) perfis = clPerfisJson(JSON.parse(t), rede);
      else perfis = clCsv(texto).map((o) => clChave(o, rede)).filter(Boolean);
      const mapa = new Map();
      for (const p of perfis) { const a = mapa.get(p.chave); mapa.set(p.chave, a ? { ...a, nome: a.nome || p.nome, link: a.link || p.link } : p); }
      if (!mapa.size) { showToast(`${f.name}: não encontrei perfis (URL, usuário ou id) no arquivo.`); continue; }
      CL.listas = CL.listas.filter((l) => l.arquivo !== f.name);
      CL.listas.push({ arquivo: f.name, rotulo: f.name.replace(/\.(json|csv|txt)$/i, ''), perfis: mapa, hash: await clDigest(f, 'SHA-256') });
    } catch (e) { showToast(`${f.name}: não consegui ler (${e.message}).`); }
  }
  clDesenharCruzamento();
}

function clCruzar() {
  const cont = new Map();
  CL.listas.forEach((l, i) => l.perfis.forEach((p, k) => {
    const a = cont.get(k) || { ...p, em: [] };
    a.nome = a.nome || p.nome; a.link = a.link || p.link; a.em.push(i);
    cont.set(k, a);
  }));
  return [...cont.values()].filter((p) => p.em.length > 1).sort((a, b) => b.em.length - a.em.length || (a.nome || a.chave).localeCompare(b.nome || b.chave, 'pt'));
}

function clDesenharCruzamento() {
  const el = $('clCruzRes'); if (!el) return;
  if (!CL.listas.length) { el.innerHTML = ''; return; }
  const comuns = CL.listas.length > 1 ? clCruzar() : [];
  el.innerHTML = `
    <div class="list" style="margin-top:.75rem">
      ${CL.listas.map((l, i) => `<div class="list-item"><div class="grow">
        <div class="list-title">Lista ${i + 1}: <input type="text" class="cl-rotulo" data-i="${i}" value="${esc(l.rotulo)}" aria-label="Nome da lista ${i + 1}" style="border:0;border-bottom:1px dashed var(--border);background:transparent;font:inherit;color:inherit;min-width:0;width:min(100%,22rem)" /></div>
        <div class="list-sub">${l.perfis.size} perfis · ${esc(l.arquivo)}</div></div>
        <button type="button" class="btn btn-ghost btn-sm" data-cl-rem="${i}" aria-label="Remover lista">${icon('x', 'sm')}</button></div>`).join('')}
    </div>
    ${CL.listas.length < 2 ? `<p class="list-sub" style="margin-top:.5rem">Adicione pelo menos mais uma lista para ver os perfis em comum.</p>` : `
      <h3 style="margin:1rem 0 .25rem">${comuns.length} perfis em comum</h3>
      ${comuns.length ? `<div class="list">${comuns.slice(0, 300).map((p) => `
        <${p.link ? `a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer"` : 'div'} class="list-item"><div class="grow">
          <div class="list-title">${esc(p.nome || p.usuario || p.chave.split(':')[1])}${CL_REDES[p.rede] ? ` <span class="list-sub">· ${CL_REDES[p.rede]}</span>` : ''}</div>
          <div class="list-sub">Em ${p.em.length} listas: ${p.em.map((i) => esc(CL.listas[i].rotulo)).join(', ')}</div></div>
          ${p.link ? icon('external-link', 'sm') : ''}</${p.link ? 'a' : 'div'}>`).join('')}</div>
        ${comuns.length > 300 ? `<p class="list-sub">Mostrando 300 de ${comuns.length}; a lista completa está no CSV e no relatório.</p>` : ''}` : '<p class="list-sub">Nenhum perfil aparece em mais de uma lista.</p>'}
      <div class="callout" style="margin-top:.75rem">${icon('info')}<span>O cruzamento compara o endereço do perfil (ou o nome de usuário/id). Listas incompletas — a rede nem sempre mostra todos os amigos ou seguidores — podem esconder vínculos. Perfil em comum é indício de relação, não prova.</span></div>`}
    <div class="copy-bar">
      ${CL.listas.length > 1 ? `<button type="button" class="btn btn-primary btn-sm" id="clRelatorio">${icon('printer', 'sm')}Relatório</button>
      <button type="button" class="btn btn-secondary btn-sm" id="clCsv">${icon('file-check', 'sm')}Baixar CSV</button>` : ''}
      <button type="button" class="btn btn-secondary btn-sm" id="clLimparL">${icon('trash-2', 'sm')}Limpar</button>
    </div>`;
  el.querySelectorAll('.cl-rotulo').forEach((inp) => inp.addEventListener('change', () => { CL.listas[+inp.dataset.i].rotulo = inp.value.trim() || CL.listas[+inp.dataset.i].arquivo; clDesenharCruzamento(); }));
  el.querySelectorAll('[data-cl-rem]').forEach((b) => b.addEventListener('click', () => { CL.listas.splice(+b.dataset.clRem, 1); clDesenharCruzamento(); }));
  $('clLimparL').addEventListener('click', () => { CL.listas = []; clDesenharCruzamento(); });
  $('clCsv')?.addEventListener('click', () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const linhas = [['nome', 'rede', 'perfil', 'qtd_listas', ...CL.listas.map((l) => l.rotulo)].map(q).join(';'),
      ...clCruzar().map((p) => [p.nome || p.usuario, CL_REDES[p.rede] || '', p.link || p.chave, p.em.length, ...CL.listas.map((_, i) => (p.em.includes(i) ? 'sim' : ''))].map(q).join(';'))];
    baixarTexto('perfis-em-comum.csv', '\uFEFF' + linhas.join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
  });
  $('clRelatorio')?.addEventListener('click', clRelatorio);
}

function clRelatorio() {
  const comuns = clCruzar();
  const td = 'border:1px solid #000;padding:3pt 5pt;font-size:9pt;vertical-align:top';
  const corpo = `
    <p style="text-align:justify">Em ${esc(OF.dataHora(new Date()))}, foram comparadas ${CL.listas.length} listas de relações (amigos, seguidores, seguindo ou membros) exportadas por ferramenta de coleta de dados de rede social, com o objetivo de identificar perfis comuns a mais de uma lista. A comparação foi feita no próprio navegador, pelo endereço do perfil ou, na falta dele, pelo nome de usuário ou identificador numérico.</p>
    <p><strong>1. Listas analisadas</strong></p>
    <table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt">
      <tr><th style="${td}">#</th><th style="${td}">Lista</th><th style="${td}">Arquivo</th><th style="${td}">Perfis</th><th style="${td}">SHA-256 do arquivo</th></tr>
      ${CL.listas.map((l, i) => `<tr><td style="${td}">${i + 1}</td><td style="${td}">${esc(l.rotulo)}</td><td style="${td};word-break:break-all">${esc(l.arquivo)}</td><td style="${td}">${l.perfis.size}</td><td style="${td};font-family:monospace;font-size:7.5pt;word-break:break-all">${esc(l.hash)}</td></tr>`).join('')}
    </table>
    <p><strong>2. Perfis em comum (${comuns.length})</strong></p>
    ${comuns.length ? `<table style="border-collapse:collapse;width:100%;margin:4pt 0 10pt">
      <tr><th style="${td}">#</th><th style="${td}">Nome</th><th style="${td}">Perfil</th><th style="${td}">Presente nas listas</th></tr>
      ${comuns.map((p, i) => `<tr><td style="${td}">${i + 1}</td><td style="${td}">${esc(p.nome || p.usuario || '—')}</td><td style="${td};word-break:break-all">${esc(p.link || p.chave)}</td><td style="${td}">${p.em.map((j) => j + 1).join(', ')}</td></tr>`).join('')}
    </table>` : '<p>Nenhum perfil aparece em mais de uma lista.</p>'}
    <p style="text-align:justify;font-size:10pt"><em>Notas: a rede social nem sempre exibe a relação completa, de modo que a ausência de um perfil não descarta vínculo. Perfil em comum indica conexão entre contas, não identifica quem as utiliza. Recomenda-se conferir cada perfil e, se relevante, preservar as páginas e requisitar os dados à plataforma.</em></p>
    ${clAssinatura()}`;
  OF.imprimir('Relatório de cruzamento de relações em redes sociais', corpo);
}
