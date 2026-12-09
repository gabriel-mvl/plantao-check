/* ============================================================
   PLANTÃO CHECK — Investigação digital: utilidades comuns
   Usadas por: registro de evidência, provedor, plataformas e
   metadados. Arquivos nunca saem do aparelho: hash e metadados
   são calculados no navegador.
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

/** Carrega um script de vendor/ sob demanda (uma vez). */
const _scripts = {};
function carregarScript(src, global) {
  if (window[global]) return Promise.resolve(window[global]);
  _scripts[src] ??= new Promise((ok, falha) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => (window[global] ? ok(window[global]) : falha(new Error('Biblioteca não carregou.')));
    el.onerror = () => falha(new Error('Não foi possível carregar ' + src));
    document.head.appendChild(el);
  });
  return _scripts[src];
}

/** QR code (GIF em data URL) para um endereço. Requer vendor/qrcode-generator. */
async function qrDataUrl(texto, tamanhoCelula = 3) {
  const qrcode = await carregarScript('vendor/qrcode-generator-1.4.4.js', 'qrcode');
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createDataURL(tamanhoCelula, 2);
}

/** Baixa um texto como arquivo. */
function baixarTexto(nome, texto, tipo = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement('a'); a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** SHA-256 de um texto (hex). */
async function sha256Texto(t) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Liga uma área de arrastar-e-soltar a um callback de arquivos. */
function ligarDrop(drop, aoReceber) {
  if (!drop) return;
  ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); aoReceber([...e.dataTransfer.files]); });
}
