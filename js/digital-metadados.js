/* ============================================================
   PLANTÃO CHECK — Metadados e sinais de manipulação
   Lê no próprio aparelho: formato real, EXIF/XMP/IPTC completos,
   miniatura embutida, qualidade JPEG, indícios de captura de tela,
   marcas de geração por IA (IPTC, C2PA, Stable Diffusion, ComfyUI,
   Midjourney…) e Análise de Nível de Erro (ELA). Nada é enviado.
   ============================================================ */

const MD = { itens: [], incluirArquivo: true };

function renderMetadados() {
  setTitle('Metadados e sinais de manipulação');
  view(`
    <div class="page-narrow">
      <header class="page-head">
        <h1>Metadados e sinais de manipulação</h1>
        <p>Data e hora originais, aparelho, GPS, formato real do arquivo, edição, captura de tela e marcas de imagem gerada por inteligência artificial.</p>
      </header>
      <div class="callout" style="margin-bottom:1rem">${icon('info')}<span>A análise é feita <strong>no seu aparelho</strong>; o arquivo não é enviado a nenhum servidor. Fotos e vídeos que passaram por WhatsApp, Instagram, Facebook ou X normalmente chegam <strong>sem metadados</strong>: peça à vítima o arquivo original (no WhatsApp, enviado como “documento”) ou o próprio aparelho.</span></div>
      <section class="card"><div class="card-body">
        <label class="of-drop" for="mdArquivos">${icon('image')}<span><strong>Escolher fotos ou vídeos</strong> ou arrastar para cá</span>
          <input type="file" id="mdArquivos" multiple accept="image/*,video/*,.heic,.heif,.dng,.mov,.mp4,.webp,.avif" /></label>
      </div></section>
      <div id="mdResultado"></div>
    </div>`);
  const input = $('mdArquivos');
  input.addEventListener('change', () => { if (input.files.length) mdProcessar([...input.files]); input.value = ''; });
  ligarDrop(document.querySelector('.of-drop'), mdProcessar);
  if (MD.itens.length) mdDesenhar();
}

async function mdProcessar(files) {
  const out = $('mdResultado');
  out.innerHTML = `<div class="empty">${icon('loader-circle', 'spin')}Analisando ${files.length > 1 ? files.length + ' arquivos' : 'arquivo'}…</div>`;
  let exifr = null;
  try { exifr = await carregarScript('vendor/exifr-7.1.3.umd.js', 'exifr'); } catch (e) { /* segue sem EXIF */ }
  MD.itens = [];
  for (const f of files) {
    try { MD.itens.push(await mdAnalisar(f, exifr)); } catch (e) { MD.itens.push({ file: f, erro: e.message || String(e), campos: [], sinais: [], alertas: [], grupos: {} }); }
  }
  mdDesenhar();
}

function mdDesenhar() {
  const out = $('mdResultado');
  if (!out) return;
  out.innerHTML = MD.itens.map((it, i) => mdCartao(it, i)).join('') + `
    <div class="copy-bar">
      <button type="button" class="btn btn-primary" data-md="imprimir">${icon('printer', 'sm')}Gerar relatório em PDF</button>
      <button type="button" class="btn btn-secondary" data-md="copiar">${icon('copy', 'sm')}Copiar relatório</button>
      <label class="check-line" style="margin:0"><input type="checkbox" id="mdIncluir" ${MD.incluirArquivo ? 'checked' : ''} /> <span>Exibir o arquivo analisado no relatório</span></label>
    </div>`;
  $('mdIncluir').addEventListener('change', (e) => { MD.incluirArquivo = e.target.checked; });
  if (!out.dataset.ligado) {
    out.dataset.ligado = '1';
    out.addEventListener('click', mdClique);
  }
}

async function mdClique(e) {
  const b = e.target.closest('[data-md]');
  if (!b) return;
  const acao = b.dataset.md, it = MD.itens[+b.dataset.i];
  if (acao === 'copiar') return OF.copiarTexto(MD.itens.map(mdTexto).join('\n\n────────────\n\n'), b);
  if (acao === 'imprimir') return mdImprimir();
  if (acao === 'ela' && it) {
    b.disabled = true; b.innerHTML = `${icon('loader-circle', 'spin sm')}Calculando…`;
    try { it.ela = await mdEla(it.file); } catch (err) { it.elaErro = 'Não foi possível processar esta imagem no navegador (formato não suportado).'; }
    return mdDesenhar();
  }
  if (acao === 'endereco' && it) {
    if (!confirm('As coordenadas serão enviadas ao serviço público do OpenStreetMap (Nominatim) para obter o endereço aproximado. O arquivo não é enviado. Continuar?')) return;
    b.disabled = true;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=pt-BR&lat=${it.d.lat}&lon=${it.d.lon}`, { signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      it.endereco = j.display_name || 'Endereço não encontrado.';
    } catch (err) { it.endereco = 'Consulta indisponível no momento.'; }
    return mdDesenhar();
  }
}

/* ── Leitura de bytes e formato ──────────────────────────────── */
async function mdBytes(file, ini, fim) { return new Uint8Array(await file.slice(ini, fim).arrayBuffer()); }



/** Varre o começo e o fim do arquivo em busca de marcas de IA e de edição. */



/* ── Análise de cada arquivo ─────────────────────────────────── */
async function mdAnalisar(file, exifr) {
  const cab = await mdBytes(file, 0, Math.min(file.size, 4 * 1048576));
  const cauda = file.size > 4 * 1048576 ? await mdBytes(file, Math.max(4 * 1048576, file.size - 1048576), file.size) : new Uint8Array(0);
  const formato = mdFormato(cab);
  const ehVideo = formato.video || /^video\//.test(file.type);
  const entrada = { nome: file.name, mime: file.type, cab, cauda, grupos: {}, gps: null, dim: null, video: null, miniaturaDim: null };
  let miniatura = null;
  if (ehVideo) entrada.video = await mdVideo(file).catch(() => ({}));
  else {
    if (exifr) {
      try {
        entrada.grupos = await exifr.parse(file, MD_OPCOES_EXIFR) || {};
      } catch (e) { entrada.grupos = {}; }
      try { entrada.gps = await exifr.gps(file); } catch (e) { entrada.gps = null; }
      if (formato.fmt === 'JPEG') {
        try {
          const url = await exifr.thumbnailUrl(file);
          if (url) { miniatura = await mdImagemDataUrl(url); URL.revokeObjectURL(url); }
        } catch (e) { /* sem miniatura */ }
      }
    }
    entrada.dim = await mdDimensoes(file);
    if (miniatura) entrada.miniaturaDim = { w: miniatura.w, h: miniatura.h };
  }
  const it = { file, hash: await OF.sha256(file).catch(() => ''), ...mdMontarAnalise(entrada) };
  if (miniatura) it.miniatura = miniatura;
  it.previa = await mdPrevia(file, ehVideo).catch(() => null);
  return it;
}



/** Cópia reduzida do arquivo (ou um quadro do vídeo) para exibir na tela e no relatório. */
function mdCanvasJpeg(fonte, w, h, max = 1400) {
  const f = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(fonte, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
async function mdPrevia(file, ehVideo) {
  if (!ehVideo) {
    const b = await createImageBitmap(file);
    const r = { src: mdCanvasJpeg(b, b.width, b.height), w: b.width, h: b.height };
    b.close?.();
    return r;
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((ok) => {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      const fim = setTimeout(() => ok(null), 8000);
      v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 10); };
      v.onseeked = () => {
        clearTimeout(fim);
        if (!v.videoWidth) return ok(null);
        ok({ src: mdCanvasJpeg(v, v.videoWidth, v.videoHeight), w: v.videoWidth, h: v.videoHeight, quadro: v.currentTime });
      };
      v.onerror = () => { clearTimeout(fim); ok(null); };
      v.src = url;
    });
  } finally { URL.revokeObjectURL(url); }
}

async function mdDimensoes(file) {
  try { const b = await createImageBitmap(file); const r = { w: b.width, h: b.height }; b.close?.(); return r; } catch (e) { return null; }
}
function mdImagemDataUrl(url) {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      ok({ src: c.toDataURL('image/jpeg', 0.9), w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => ok(null);
    img.src = url;
  });
}

/** Análise de Nível de Erro: recomprime a 90% e amplia a diferença. */
async function mdEla(file) {
  const bmp = await createImageBitmap(file);
  const esc_ = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * esc_), h = Math.round(bmp.height * esc_);
  const c1 = document.createElement('canvas'); c1.width = w; c1.height = h;
  const x1 = c1.getContext('2d'); x1.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise((ok) => c1.toBlob(ok, 'image/jpeg', 0.9));
  const bmp2 = await createImageBitmap(blob);
  const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
  const x2 = c2.getContext('2d'); x2.drawImage(bmp2, 0, 0);
  const a = x1.getImageData(0, 0, w, h), b = x2.getImageData(0, 0, w, h);
  for (let i = 0; i < a.data.length; i += 4) {
    for (let k = 0; k < 3; k++) a.data[i + k] = Math.min(255, Math.abs(a.data[i + k] - b.data[i + k]) * 18);
    a.data[i + 3] = 255;
  }
  x1.putImageData(a, 0, 0);
  bmp.close?.(); bmp2.close?.();
  return c1.toDataURL('image/png');
}

/** Lê metadados de vídeo MP4/MOV do começo e do fim do arquivo. */
async function mdVideo(file) {
  const r = {};
  const trecho = 6 * 1048576;
  const partes = file.size <= trecho * 2 ? [file] : [file.slice(0, trecho), file.slice(file.size - trecho)];
  for (const parte of partes) mdVideoBytes(new Uint8Array(await parte.arrayBuffer()), r);
  return r;
}

/* ── Veredito sobre IA ───────────────────────────────────────── */

const MD_AVISO_IA = 'A ferramenta procura marcas gravadas nos metadados (IPTC, C2PA/Content Credentials, parâmetros de Stable Diffusion e ComfyUI, nomes de geradores). Não analisa o conteúdo visual. Em caso relevante, recomenda-se o exame pericial do arquivo original.';

function mdCartao(it, i) {
  if (it.erro) return `<section class="card"><div class="card-body"><div class="callout warn">${icon('triangle-alert')}<span>${esc(it.file.name)}: ${esc(it.erro)}</span></div></div></section>`;
  const v = mdVeredito(it);
  const gps = mdTemGps(it.d);
  const grupos = Object.entries(it.grupos || {}).filter(([, g]) => g && typeof g === 'object' && !(g instanceof Uint8Array));
  const ehImagem = !it.ehVideo && /JPEG|PNG|WEBP|GIF|BMP|AVIF/.test(it.formato.fmt);
  return `
    <section class="card">
      <div class="card-head"><div><h2 style="word-break:break-all">${esc(it.file.name)}</h2><p>${OF.bytes(it.file.size)} · ${esc(it.formato.fmt)}</p></div></div>
      <div class="card-body">
        ${it.previa ? `<img src="${it.previa.src}" alt="Arquivo analisado" style="display:block;max-width:100%;max-height:280px;margin:0 auto .75rem;border:1px solid var(--border);border-radius:6px" />` : ''}
        <div class="callout ${v.classe}" style="margin-bottom:.75rem">${icon(v.classe ? 'triangle-alert' : 'shield-check')}<span><strong>${esc(v.titulo)}.</strong> ${esc(v.resumo)}
          ${it.sinais.length ? `<ul style="margin:.4rem 0 0 1rem;padding:0">${it.sinais.map((s) => `<li>${esc(s.texto)}</li>`).join('')}</ul>` : ''}</span></div>
        ${it.campos.length ? linhasKV(it.campos.map(([k, val]) => [k, esc(val)])) : `<div class="callout warn">${icon('triangle-alert')}<span>Nenhum metadado encontrado. O arquivo provavelmente passou por aplicativo de mensagem ou rede social, que apagam esses dados.</span></div>`}
        ${it.alertas.map((a) => `<div class="callout ${a.nivel === 'warn' ? 'warn' : ''}" style="margin-top:.6rem">${icon(a.nivel === 'warn' ? 'triangle-alert' : 'info')}<span>${esc(a.texto)}</span></div>`).join('')}
        ${gps ? `<div class="copy-bar">
            <a class="btn btn-secondary btn-sm" href="https://www.google.com/maps?q=${it.d.lat},${it.d.lon}" target="_blank" rel="noopener noreferrer">${icon('map-pin', 'sm')}Google Maps</a>
            <a class="btn btn-ghost btn-sm" href="https://www.openstreetmap.org/?mlat=${it.d.lat}&mlon=${it.d.lon}#map=18/${it.d.lat}/${it.d.lon}" target="_blank" rel="noopener noreferrer">${icon('external-link', 'sm')}OpenStreetMap</a>
            ${it.endereco ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-md="endereco" data-i="${i}">${icon('search', 'sm')}Endereço aproximado</button>`}
          </div>${it.endereco ? `<p class="list-sub" style="margin-top:.4rem"><strong>Endereço aproximado (OpenStreetMap):</strong> ${esc(it.endereco)}</p>` : ''}` : ''}
        ${it.miniatura ? `<details style="margin-top:.75rem"><summary>Miniatura embutida no arquivo (${it.miniatura.w} × ${it.miniatura.h})</summary>
            <p class="list-sub">Gerada pela câmera no momento da foto. Se a imagem foi recortada ou editada depois, a miniatura pode ainda mostrar o conteúdo original.</p>
            <img src="${it.miniatura.src}" alt="Miniatura embutida" style="max-width:100%;border:1px solid var(--border);border-radius:6px" /></details>` : ''}
        ${ehImagem ? `<details style="margin-top:.75rem" ${it.ela || it.elaErro ? 'open' : ''}><summary>Análise de nível de erro (ELA)</summary>
            <p class="list-sub">A imagem é recomprimida e as diferenças são ampliadas. Numa foto sem edição, áreas semelhantes aparecem com brilho parecido; um trecho colado ou retocado costuma destoar (bem mais claro ou mais escuro que o entorno). Bordas e texturas naturalmente brilham mais. É um apoio visual, não prova.</p>
            ${it.ela ? `<img src="${it.ela}" alt="Resultado da ELA" style="max-width:100%;border:1px solid var(--border);border-radius:6px" />`
              : it.elaErro ? `<p class="list-sub">${esc(it.elaErro)}</p>` : `<button type="button" class="btn btn-secondary btn-sm" data-md="ela" data-i="${i}">${icon('image', 'sm')}Calcular ELA</button>`}
          </details>` : ''}
        ${grupos.length ? `<details style="margin-top:.75rem"><summary>Todos os metadados (${grupos.reduce((n, [, g]) => n + Object.keys(g).length, 0)} campos)</summary>
            ${grupos.map(([nome, g]) => `<p class="list-sub" style="margin:.6rem 0 .2rem"><strong>${esc(nome.toUpperCase())}</strong></p>${linhasKV(Object.entries(g).map(([k, val]) => [k, esc(mdValor(val))]))}`).join('')}
          </details>` : ''}
        <p class="list-sub" style="margin-top:.6rem">SHA-256: <span class="mono of-hash">${esc(it.hash)}</span></p>
        ${i === MD.itens.length - 1 ? `<p class="list-sub" style="margin-top:.4rem">${esc(MD_AVISO_IA)} Verificador oficial de credenciais de conteúdo: <a href="https://contentcredentials.org/verify" target="_blank" rel="noopener noreferrer">contentcredentials.org/verify</a> (o arquivo é enviado a terceiros: use cópia e avalie o sigilo).</p>` : ''}
      </div>
    </section>`;
}

function mdValor(v) {
  if (v == null) return '';
  if (v instanceof Date) return isNaN(v) ? '' : v.toISOString().replace('T', ' ').slice(0, 19) + ' (UTC)';
  if (v instanceof Uint8Array || ArrayBuffer.isView(v)) return `[dados binários, ${v.length} bytes]`;
  if (Array.isArray(v)) return v.length > 12 ? `[${v.length} valores]` : v.map(mdValor).join(', ');
  if (typeof v === 'object') { const s = JSON.stringify(v); return s.length > 300 ? s.slice(0, 300) + '…' : s; }
  const s = String(v);
  return s.length > 500 ? s.slice(0, 500) + '…' : s;
}

function mdTexto(it) {
  if (it.erro) return `Arquivo: ${it.file.name}\nErro: ${it.erro}`;
  const v = mdVeredito(it);
  return [
    `Arquivo: ${it.file.name}`,
    `Tamanho: ${OF.bytes(it.file.size)} — formato real: ${it.formato.fmt}`,
    `SHA-256: ${it.hash}`,
    ...(it.campos.length ? it.campos.map(([k, val]) => `${k}: ${val}`) : ['Metadados: nenhum encontrado (provavelmente removidos por aplicativo de mensagem ou rede social).']),
    ...(mdTemGps(it.d) ? [`Mapa: https://www.google.com/maps?q=${it.d.lat},${it.d.lon}`] : []),
    ...(it.endereco ? [`Endereço aproximado (OpenStreetMap): ${it.endereco}`] : []),
    `Inteligência artificial: ${v.titulo}.${it.sinais.length ? '' : ' ' + v.resumo}`,
    ...it.sinais.map((s) => `  - ${s.texto}`),
    ...(it.alertas.length ? ['Observações:', ...it.alertas.map((a) => `  - ${a.texto}`)] : []),
  ].join('\n');
}

function mdImprimir() {
  const ass = OF.assinatura();
  const blocos = MD.itens.map((it) => `
    <div style="border-top:1px solid #000;padding:8pt 0 0;margin:0 0 12pt">
      ${MD.incluirArquivo ? (it.previa ? `<div style="text-align:center;margin:0 0 6pt;page-break-inside:avoid;break-inside:avoid"><img src="${it.previa.src}" style="max-width:100%;max-height:9cm;border:1px solid #999" /><br>
        <span style="font-size:8pt">${it.previa.quadro != null ? `Quadro do vídeo em ${it.previa.quadro.toFixed(1).replace('.', ',')} s. ` : ''}Reprodução do arquivo analisado (cópia reduzida para visualização; a integridade refere-se ao arquivo original, identificado pelo hash SHA-256).</span></div>`
        : `<p style="font-size:8.5pt;margin:0 0 6pt;font-style:italic">Visualização do arquivo indisponível neste navegador (formato ${esc(it.formato?.fmt || 'desconhecido')}).</p>`) : ''}
      <pre style="white-space:pre-wrap;font-family:Arial,sans-serif;font-size:9.5pt;margin:0">${esc(mdTexto(it))}</pre>
      ${it.miniatura || it.ela ? `<table style="width:100%;margin-top:6pt"><tr>
        ${it.miniatura ? `<td style="vertical-align:top;text-align:center;font-size:8pt"><img src="${it.miniatura.src}" style="max-width:220px;max-height:220px" /><br>Miniatura embutida</td>` : ''}
        ${it.ela ? `<td style="vertical-align:top;text-align:center;font-size:8pt"><img src="${it.ela}" style="max-width:300px;max-height:300px" /><br>Análise de nível de erro (ELA)</td>` : ''}
      </tr></table>` : ''}
    </div>`).join('');
  const P = (t, est = '') => `<p style="text-align:justify;margin:0 0 6pt;${est}">${t}</p>`;
  const H = (t) => `<p style="margin:12pt 0 5pt"><strong>${t}</strong></p>`;
  const li = (itens) => `<ol style="margin:0 0 8pt 14pt;padding:0;font-size:9.5pt;text-align:justify">${itens.map((t) => `<li style="margin:0 0 3pt">${t}</li>`).join('')}</ol>`;
  const comEla = MD.itens.some((it) => it.ela), comEnd = MD.itens.some((it) => it.endereco);
  const metodo = li([
    '<strong>Integridade.</strong> Cálculo do hash SHA-256 sobre o conteúdo integral de cada arquivo, pela interface criptográfica do próprio navegador (Web Crypto API).',
    '<strong>Formato.</strong> Identificação do formato real pela assinatura binária do arquivo (bytes iniciais) e comparação com a extensão do nome.',
    '<strong>Metadados.</strong> Leitura dos blocos EXIF, XMP, IPTC e ICC das imagens com a biblioteca de código aberto exifr (versão 7.1.3) e, em vídeos MP4/MOV, do cabeçalho de criação (átomo “mvhd”) e dos metadados QuickTime.',
    '<strong>Sinais de edição.</strong> Verificação do campo “Software”, de divergência entre datas de criação e modificação, da proporção da miniatura embutida em relação à imagem, da qualidade JPEG estimada pela tabela de quantização (método da biblioteca libjpeg) e de indícios de captura de tela.',
    '<strong>Sinais de inteligência artificial.</strong> Busca, no início (até 4 MB) e no final (1 MB) do arquivo, de: (a) campo IPTC “digitalSourceType” com os valores do vocabulário IPTC para mídia gerada por IA; (b) manifesto de credenciais de conteúdo C2PA e o programa gerador nele declarado; (c) blocos de texto PNG com parâmetros de geração (Stable Diffusion, ComfyUI); (d) nomes de geradores de imagem e de aplicativos de edição com recursos de IA. O resultado é classificado em “marcas de IA encontradas”, “indícios” ou “nenhuma marca”.',
    ...(comEla ? ['<strong>Análise de nível de erro (ELA).</strong> Recompressão da imagem em JPEG com qualidade de 90% e ampliação (18 vezes) da diferença entre a imagem e sua recompressão, para apoio visual.'] : []),
    ...(comEnd ? ['<strong>Endereço aproximado.</strong> Consulta das coordenadas GPS ao serviço público Nominatim, do OpenStreetMap, a pedido do usuário. O arquivo não foi enviado.'] : []),
    ...(MD.incluirArquivo ? ['<strong>Reprodução.</strong> Cópia reduzida de cada imagem (ou quadro de vídeo), gerada apenas para visualização neste relatório.'] : []),
  ]);
  const notas = `<div style="margin-top:18pt;border-top:1px solid #000;padding-top:6pt;font-size:8.5pt">
    <p style="margin:0 0 4pt"><strong>Notas sobre a ferramenta</strong></p>
    <ul style="margin:0 0 0 14pt;padding:0;text-align:justify">
      <li>Relatório gerado pela ferramenta “Metadados e sinais de IA” do PlantãoCheck, aplicativo web de apoio operacional independente. A análise é feita no próprio navegador do usuário; os arquivos não são enviados a servidores.</li>
      <li>A ferramenta examina apenas marcas gravadas no arquivo (metadados e manifestos). Não analisa o conteúdo visual da imagem. A ausência de marcas não comprova autenticidade: elas são facilmente removidas, inclusive por aplicativos de mensagem e redes sociais, e marcas d’água invisíveis (como o SynthID, do Google) não são detectáveis por este método.</li>
      <li>A qualidade JPEG é estimativa, e a análise de nível de erro é apoio visual, não prova de manipulação.</li>
      <li>Em caso relevante, recomenda-se o encaminhamento do arquivo original para exame pericial.</li>
    </ul></div>`;
  OF.imprimir('Relatório de análise de metadados e sinais de manipulação',
    P(`Análise realizada em ${esc(OF.dataHora(new Date()))} (horário de Brasília) por ${esc(ass.nome || '[nome]')}, ${esc(ass.cargo || '[cargo]')}, por meio da ferramenta “Metadados e sinais de IA” do PlantãoCheck, com leitura local de ${MD.itens.length} arquivo(s) no próprio aparelho, sem envio a terceiros.`)
    + H('1. Metodologia') + metodo
    + H('2. Resultados por arquivo')
    + blocos
    + `<div style="margin-top:28pt;text-align:center;page-break-inside:avoid">________________________________<br><strong>${esc(ass.nome || '[nome]')}</strong><br>${esc(ass.cargo || '[cargo]')}</div>`
    + notas);
}
