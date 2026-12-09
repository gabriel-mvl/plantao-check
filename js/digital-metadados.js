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

function mdFormato(b) {
  const a = (i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { fmt: 'JPEG', ext: ['jpg', 'jpeg', 'jfif'] };
  if (b[0] === 0x89 && a(1, 'PNG')) return { fmt: 'PNG', ext: ['png'] };
  if (a(0, 'GIF8')) return { fmt: 'GIF', ext: ['gif'] };
  if (a(0, 'RIFF') && a(8, 'WEBP')) return { fmt: 'WEBP', ext: ['webp'] };
  if (a(0, 'BM')) return { fmt: 'BMP', ext: ['bmp'] };
  if (a(0, 'II*\0') || a(0, 'MM\0*')) return { fmt: 'TIFF/RAW', ext: ['tif', 'tiff', 'dng', 'cr2', 'nef', 'arw'] };
  if (a(4, 'ftyp')) {
    const marca = String.fromCharCode(...b.slice(8, 12));
    if (/hei|hev|mif1|msf1/.test(marca)) return { fmt: 'HEIC/HEIF', ext: ['heic', 'heif'] };
    if (/avi/.test(marca)) return { fmt: 'AVIF', ext: ['avif'] };
    if (/qt/.test(marca)) return { fmt: 'QuickTime (MOV)', ext: ['mov', 'qt'], video: true };
    if (/3g/.test(marca)) return { fmt: '3GP', ext: ['3gp', '3g2'], video: true };
    return { fmt: 'MP4', ext: ['mp4', 'm4v', 'mov'], video: true };
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { fmt: 'Matroska/WebM', ext: ['mkv', 'webm'], video: true };
  return { fmt: 'Desconhecido', ext: [] };
}

/** Estima a qualidade JPEG pela tabela de quantização de luminância (método do libjpeg). */
function mdQualidadeJpeg(b) {
  const STD = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
    18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
  const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
    35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
  let i = 2, tabelas = 0;
  while (i + 4 < b.length && b[i] === 0xff) {
    const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
    if (m === 0xda) break;
    if (m === 0xdb) {
      let p = i + 4;
      while (p < i + 2 + len) {
        const pq = b[p] >> 4, tq = b[p] & 15; p++;
        const q = []; for (let k = 0; k < 64; k++) { q.push(pq ? (b[p] << 8) | b[p + 1] : b[p]); p += pq ? 2 : 1; }
        tabelas++;
        if (tq === 0) {
          const s = q.reduce((acc, v, k) => acc + (v * 100) / STD[ZZ[k]], 0) / 64;
          const qual = s <= 100 ? (200 - s) / 2 : 5000 / s;
          return { qualidade: Math.max(1, Math.min(100, Math.round(qual))), tabelas };
        }
      }
    }
    i += 2 + len;
  }
  return null;
}

/** Varre o começo e o fim do arquivo em busca de marcas de IA e de edição. */
/** Lê os blocos de texto de um PNG (tEXt e iTXt), onde geradores gravam prompt e parâmetros. */
function mdTextosPng(b) {
  const out = {};
  if (!(b[0] === 0x89 && b[1] === 0x50)) return out;
  let i = 8;
  const dec = new TextDecoder('utf-8');
  while (i + 12 <= b.length) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const tipo = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if (i + 12 + len > b.length) break;
    if (tipo === 'tEXt' || tipo === 'iTXt') {
      const d = b.subarray(i + 8, i + 8 + len), z = d.indexOf(0);
      if (z > 0) {
        const chave = String.fromCharCode(...d.subarray(0, z));
        let corpo = d.subarray(z + 1);
        if (tipo === 'iTXt') { if (corpo[0] !== 0) { i += 12 + len; continue; } let k = 2; for (let n = 0; n < 2; n++) k = corpo.indexOf(0, k) + 1; corpo = corpo.subarray(k); }
        out[chave] = dec.decode(corpo);
      }
    }
    if (tipo === 'IEND') break;
    i += 12 + len;
  }
  return out;
}

/** Lê um texto CBOR logo após a chave (formato do manifesto C2PA). */
function mdCborTexto(txt, pos) {
  const c = txt.charCodeAt(pos);
  let len = -1, ini = pos + 1;
  if (c >= 0x60 && c <= 0x77) len = c - 0x60;
  else if (c === 0x78) { len = txt.charCodeAt(pos + 1); ini = pos + 2; }
  if (len < 1) return '';
  const v = txt.slice(ini, ini + len);
  return /^[\x20-\x7e]+$/.test(v) ? v.trim() : '';
}
/** Nome do programa que gerou o manifesto C2PA (claim_generator ou claim_generator_info.name). */
function mdC2paGerador(txt) {
  const nomes = [];
  let i = txt.indexOf('claim_generator_info');
  if (i >= 0) {
    const j = txt.indexOf('name', i + 20);
    if (j > 0 && j - i < 80) { const n = mdCborTexto(txt, j + 4); if (n) nomes.push(n); }
  }
  const re = /claim_generator(?!_info)/g; let m;
  while ((m = re.exec(txt)) && nomes.length < 3) { const n = mdCborTexto(txt, m.index + 15); if (n && !nomes.includes(n)) nomes.push(n); }
  return nomes.join('; ');
}

function mdSinaisIA(txt, strings, png = {}) {
  const sinais = [];
  const add = (nivel, texto) => { if (!sinais.some((s) => s.texto === texto)) sinais.push({ nivel, texto }); };
  if (/compositeWithTrainedAlgorithmicMedia/.test(strings)) add('forte', 'IPTC “digitalSourceType”: composição que inclui conteúdo gerado por IA (compositeWithTrainedAlgorithmicMedia).');
  else if (/trainedAlgorithmicMedia/.test(strings)) add('forte', 'IPTC “digitalSourceType”: mídia gerada por algoritmo treinado — IA (trainedAlgorithmicMedia).');
  if (/algorithmicMedia\b/.test(strings) && !/trainedAlgorithmicMedia/.test(strings)) add('indicio', 'IPTC “digitalSourceType”: mídia gerada por algoritmo (algorithmicMedia).');

  const c2pa = /c2pa/i.test(strings) && /jumb|jumd|c2pa\.claim|c2pa\.manifest/i.test(txt);
  if (c2pa) {
    const ger = mdC2paGerador(txt);
    add('info', `Credenciais de conteúdo (C2PA) presentes${ger ? ` — gerador declarado: “${ger}”` : ''}. Confira o histórico completo no verificador oficial.`);
  }
  const par = png.parameters || '';
  if (/Steps: \d+, Sampler: /.test(par || strings)) {
    const modelo = (par.match(/Model: ([^,\n]{2,80})/) || [])[1];
    const prompt = par ? par.split(/\nNegative prompt:|\nSteps: /)[0].trim() : '';
    add('forte', `Parâmetros de geração do Stable Diffusion (passos, sampler, seed)${modelo ? `, modelo “${modelo.trim()}”` : ''}.${prompt ? ` Prompt gravado: “${prompt.slice(0, 300)}${prompt.length > 300 ? '…' : ''}”` : ''}`);
  }
  if (png.prompt && /class_type/.test(png.prompt)) add('forte', 'Fluxo de geração do ComfyUI gravado no arquivo (KSampler).');
  if (png.Software && /NovelAI/i.test(png.Software)) add('forte', 'Gerada pelo NovelAI (campo Software).');
  if (/"class_type"\s*:\s*"(KSampler|CheckpointLoader)/.test(strings)) add('forte', 'Fluxo de geração do ComfyUI gravado no arquivo (KSampler).');
  const marcas = [
    [/midjourney/i, 'Midjourney'], [/NovelAI/, 'NovelAI'], [/invokeai/i, 'InvokeAI'], [/DALL[·\-· ]?E/i, 'DALL·E (OpenAI)'],
    [/OpenAI|ChatGPT/, 'OpenAI / ChatGPT'], [/Adobe Firefly|Generative Fill|Generative Expand/i, 'Adobe Firefly (geração ou preenchimento generativo)'],
    [/Made with Google AI|Google Imagen|Imagen \d|Gemini/i, 'Google (Gemini / Imagen)'], [/Imagined with AI|Meta AI/, 'Meta AI'],
    [/Leonardo\.?Ai/i, 'Leonardo.Ai'], [/Ideogram/i, 'Ideogram'], [/\bGrok\b|Aurora by xAI/, 'Grok (xAI)'],
    [/stable[ _-]?diffusion|SDXL|stability\.ai/i, 'Stable Diffusion'], [/black-forest-labs|FLUX\.1/i, 'FLUX (Black Forest Labs)'],
    [/Runway(ML)?\b/, 'Runway'], [/\bSora\b/, 'Sora (OpenAI)'], [/\bVeo \d|Google Veo/, 'Google Veo'], [/Kling AI|Kuaishou/i, 'Kling'],
    [/Bing Image Creator|Microsoft Designer|Copilot Designer/i, 'Microsoft Designer / Bing Image Creator'], [/Canva.{0,20}(Magic|AI)/i, 'Canva (recursos de IA)'],
  ];
  for (const [re, nome] of marcas) if (re.test(strings)) add('forte', `Menção a ferramenta de geração por IA no arquivo: ${nome}.`);
  const apps = [[/FaceApp/i, 'FaceApp'], [/Remini/i, 'Remini'], [/Lensa/i, 'Lensa'], [/Facetune/i, 'Facetune'], [/Meitu/i, 'Meitu'], [/BeautyPlus/i, 'BeautyPlus'], [/Photoroom/i, 'Photoroom'], [/Picsart/i, 'Picsart']];
  for (const [re, nome] of apps) if (re.test(strings)) add('indicio', `Aplicativo de edição com recursos de IA (${nome}): rosto, fundo ou detalhes podem ter sido alterados.`);
  return sinais;
}

/* ── Análise de cada arquivo ─────────────────────────────────── */
async function mdAnalisar(file, exifr) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const cab = await mdBytes(file, 0, Math.min(file.size, 4 * 1048576));
  const cauda = file.size > 4 * 1048576 ? await mdBytes(file, Math.max(4 * 1048576, file.size - 1048576), file.size) : new Uint8Array(0);
  const txt = new TextDecoder('latin1').decode(cab) + '\n' + new TextDecoder('latin1').decode(cauda);
  const strings = (txt.match(/[\x20-\x7e\xa0-\xff\t\n]{6,}/g) || []).join('\n');
  const formato = mdFormato(cab);
  const hash = await OF.sha256(file).catch(() => '');
  const ehVideo = formato.video || /^video\//.test(file.type);
  const it = { file, hash, formato, ext, ehVideo, campos: [], alertas: [], sinais: mdSinaisIA(txt, strings, mdTextosPng(cab)), grupos: {}, d: {} };

  if (formato.ext.length && ext && !formato.ext.includes(ext)) it.alertas.push({ nivel: 'warn', texto: `A extensão “.${ext}” não corresponde ao conteúdo real do arquivo (${formato.fmt}). O arquivo foi renomeado ou convertido.` });

  if (ehVideo) {
    const v = await mdVideo(file).catch(() => ({}));
    it.d = v;
    it.campos = [
      ['Formato real', formato.fmt],
      ['Criação do vídeo', v.criacao ? `${utcTexto(v.criacao)} — ${OF.dataHora(v.criacao)} (Brasília)` : ''],
      ['Data gravada pelo iPhone', v.dataApple || ''],
      ['Aparelho', v.modelo || ''],
      ['Sistema', v.software || ''],
      ['Coordenadas GPS', mdTemGps(v) ? `${v.lat.toFixed(6)}, ${v.lon.toFixed(6)}` : ''],
    ];
    if (v.criacao && v.criacao.getUTCFullYear() === 1904) it.alertas.push({ nivel: 'info', texto: 'Data de criação zerada: comum em vídeos reprocessados por aplicativos.' });
  } else {
    let g = {};
    if (exifr) {
      try {
        g = await exifr.parse(file, { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: true, ifd1: true, jfif: true, ihdr: true, interop: true, makerNote: false, userComment: true, mergeOutput: false, translateValues: true, reviveValues: true }) || {};
      } catch (e) { g = {}; }
    }
    it.grupos = g;
    const m = Object.assign({}, ...Object.entries(g).filter(([k, v]) => k !== 'ifd1' && v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array)).map(([, v]) => v));
    let gps = null;
    try { gps = exifr ? await exifr.gps(file) : null; } catch (e) { gps = null; }
    const dim = await mdDimensoes(file);
    const comentario = mdTextoCampo(m.UserComment);
    const d = {
      original: m.DateTimeOriginal, digitalizada: m.CreateDate, modificada: m.ModifyDate, fuso: m.OffsetTimeOriginal || m.OffsetTime,
      marca: m.Make, modelo: m.Model, lente: [m.LensMake, m.LensModel].filter(Boolean).join(' '), software: m.Software || m.CreatorTool || m.HistorySoftwareAgent,
      autor: m.Artist || m.Creator || m.OwnerName || m.CameraOwnerName, serie: m.BodySerialNumber || m.SerialNumber, idImagem: m.ImageUniqueID,
      largura: dim?.w || m.ExifImageWidth || m.ImageWidth, altura: dim?.h || m.ExifImageHeight || m.ImageHeight,
      exposicao: m.ExposureTime, abertura: m.FNumber, iso: m.ISO || m.ISOSpeedRatings, focal: m.FocalLength, focal35: m.FocalLengthIn35mmFormat, flash: m.Flash, orientacao: m.Orientation,
      lat: gps?.latitude, lon: gps?.longitude, altitude: m.GPSAltitude, direcao: m.GPSImgDirection, velocidade: m.GPSSpeed, precisao: m.GPSHPositioningError,
      gpsData: m.GPSDateStamp ? `${String(m.GPSDateStamp).split(/[:-]/).reverse().join('/')} ${Array.isArray(m.GPSTimeStamp) ? m.GPSTimeStamp.map((n) => String(Math.floor(n)).padStart(2, '0')).join(':') : (m.GPSTimeStamp || '')} UTC` : '',
      comentario, descricao: mdTextoCampo(m.ImageDescription || m.description || m.Caption),
    };
    it.d = d;
    const fmtD = (s) => {
      if (!s) return '';
      if (s instanceof Date) return isNaN(s) ? '' : `${String(s.getDate()).padStart(2, '0')}/${String(s.getMonth() + 1).padStart(2, '0')}/${s.getFullYear()} ${s.toTimeString().slice(0, 8)}`;
      const x = String(s).match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}:\d{2}:\d{2})/);
      return x ? `${x[3]}/${x[2]}/${x[1]} ${x[4]}` : String(s);
    };
    const num = (v, f) => (typeof v === 'number' && !isNaN(v) ? f(v) : '');
    it.campos = [
      ['Formato real', formato.fmt + (it.ext ? ` (extensão .${it.ext})` : '')],
      ['Data e hora originais', fmtD(d.original) + (d.original && d.fuso ? ` (UTC${d.fuso})` : d.original ? ' (relógio do aparelho, sem fuso)' : '')],
      ['Data de digitalização', fmtD(d.digitalizada)],
      ['Última modificação', fmtD(d.modificada)],
      ['Aparelho', [d.marca, d.modelo].filter(Boolean).join(' ')],
      ['Número de série do aparelho', d.serie || ''],
      ['Lente', d.lente],
      ['Software', d.software || ''],
      ['Autor / proprietário', d.autor || ''],
      ['ID único da imagem', d.idImagem || ''],
      ['Comentário gravado', d.comentario],
      ['Descrição', d.descricao],
      ['Dimensões', d.largura && d.altura ? `${d.largura} × ${d.altura} px` : ''],
      ['Exposição', [num(d.exposicao, (v) => (v < 1 ? `1/${Math.round(1 / v)} s` : `${v} s`)), num(d.abertura, (v) => `f/${v}`), d.iso ? `ISO ${d.iso}` : '', num(d.focal, (v) => `${v} mm`) + (d.focal35 ? ` (${d.focal35} mm eq.)` : '')].filter(Boolean).join(' · ')],
      ['Flash', typeof d.flash === 'string' ? d.flash : ''],
      ['Orientação', typeof d.orientacao === 'string' ? d.orientacao : ''],
      ['Coordenadas GPS', mdTemGps(d) ? `${d.lat.toFixed(6)}, ${d.lon.toFixed(6)}` : ''],
      ['Altitude', num(d.altitude, (v) => `${v.toFixed(0)} m`)],
      ['Direção da câmera', num(d.direcao, (v) => `${v.toFixed(0)}° (${['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(v / 45) % 8]})`)],
      ['Velocidade no momento', num(d.velocidade, (v) => `${v.toFixed(1)} ${m.GPSSpeedRef === 'K' || m.GPSSpeedRef === 'Kilometers per hour' ? 'km/h' : (m.GPSSpeedRef || '')}`.trim())],
      ['Precisão do GPS', num(d.precisao, (v) => `± ${v.toFixed(0)} m`)],
      ['Data e hora do GPS', d.gpsData || ''],
    ];

    // Qualidade JPEG (recompressões sucessivas reduzem a qualidade)
    if (formato.fmt === 'JPEG') {
      const q = mdQualidadeJpeg(cab);
      if (q) {
        it.campos.push(['Qualidade JPEG estimada', `${q.qualidade}%`]);
        if (q.qualidade < 80) it.alertas.push({ nivel: 'info', texto: `Qualidade JPEG estimada em ${q.qualidade}%: típica de arquivo recomprimido por aplicativo de mensagem, rede social ou editor. Câmeras de celular costumam gravar acima de 90%.` });
      }
    }

    // Edição declarada
    if (d.software && /photoshop|lightroom|gimp|snapseed|picsart|canva|facetune|meitu|vsco|affinity|pixelmator|paint\.net|krita|capcut|inshot|polarr|airbrush/i.test(d.software))
      it.alertas.push({ nivel: 'warn', texto: `O campo “Software” indica edição (${d.software}). Conteúdo e datas podem não ser os originais.` });
    if (d.original && d.modificada && fmtD(d.original) !== fmtD(d.modificada))
      it.alertas.push({ nivel: 'info', texto: 'A data de modificação difere da original: o arquivo pode ter sido editado, girado ou exportado depois de tirado.' });

    // Captura de tela
    const print = /screenshot/i.test(d.comentario || '') || /screenshot|captura de tela|screen ?shot|print[_ -]?tela|Screenshot_\d/i.test(file.name)
      || /Screenshot/.test(strings.slice(0, 20000)) || (formato.fmt === 'PNG' && !d.marca && !d.modelo && !it.sinais.length);
    if (print) it.alertas.push({ nivel: 'info', texto: 'Indícios de captura de tela (print): não é a foto original da câmera. A data refere-se ao momento do print; procure o arquivo original no aparelho.' });

    // Sem dados de câmera
    const semCamera = !d.marca && !d.modelo && !d.original;
    if (semCamera && !print) it.alertas.push({ nivel: 'info', texto: 'Sem dados de câmera: metadados removidos (aplicativo de mensagem, rede social ou edição) ou imagem não produzida por câmera.' });

    // Indício fraco de IA: sem câmera, formato e dimensões típicas de geradores
    const tipicas = [512, 640, 768, 832, 896, 960, 1024, 1152, 1216, 1280, 1344, 1408, 1536, 1664, 1792, 2048];
    if (semCamera && !it.sinais.some((s) => s.nivel === 'forte') && /PNG|WEBP/.test(formato.fmt) && d.largura && d.altura
      && d.largura % 64 === 0 && d.altura % 64 === 0 && tipicas.includes(d.largura) && tipicas.includes(d.altura))
      it.sinais.push({ nivel: 'fraco', texto: `Sem dados de câmera e dimensões típicas de geradores de imagem (${d.largura} × ${d.altura}, múltiplos de 64). Sozinho, é indício fraco.` });

    // Miniatura embutida
    if (exifr && formato.fmt === 'JPEG') {
      try {
        const url = await exifr.thumbnailUrl(file);
        if (url) {
          it.miniatura = await mdImagemDataUrl(url);
          URL.revokeObjectURL(url);
          if (it.miniatura && d.largura && d.altura) {
            const rm = it.miniatura.w / it.miniatura.h, ri = d.largura / d.altura;
            const difere = Math.min(Math.abs(rm - ri), Math.abs(rm - 1 / ri)) / ri > 0.04;
            if (difere) it.alertas.push({ nivel: 'warn', texto: 'A miniatura embutida tem proporção diferente da imagem: a foto pode ter sido recortada ou editada sem atualizar a miniatura, que pode mostrar o conteúdo original. Compare as duas.' });
          }
        }
      } catch (e) { /* sem miniatura */ }
    }
  }
  it.campos = it.campos.filter(([, v]) => v);
  it.previa = await mdPrevia(file, ehVideo).catch(() => null);
  return it;
}

function mdTemGps(d) { return typeof d.lat === 'number' && typeof d.lon === 'number' && !isNaN(d.lat) && !(d.lat === 0 && d.lon === 0); }

function mdTextoCampo(v) {
  if (v == null) return '';
  if (v instanceof Uint8Array) {
    const corpo = /^(ASCII|UNICODE|JIS)/.test(String.fromCharCode(...v.slice(0, 8))) ? v.slice(8) : v;
    return new TextDecoder(/^UNICODE/.test(String.fromCharCode(...v.slice(0, 8))) ? 'utf-16' : 'latin1').decode(corpo).replace(/\0/g, '').trim();
  }
  if (typeof v === 'object') return v.value || v.lang || Object.values(v)[0] || '';
  return String(v).replace(/\0/g, '').trim();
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

/* ── Veredito sobre IA ───────────────────────────────────────── */
function mdVeredito(it) {
  const fortes = it.sinais.filter((s) => s.nivel === 'forte'), ind = it.sinais.filter((s) => s.nivel === 'indicio' || s.nivel === 'fraco');
  if (fortes.length) return { classe: 'danger', titulo: 'Marcas de geração ou alteração por IA encontradas', resumo: 'O próprio arquivo declara uso de ferramenta de inteligência artificial.' };
  if (ind.length) return { classe: 'warn', titulo: 'Indícios de uso de IA ou de edição', resumo: 'Há sinais que merecem verificação, mas que sozinhos não comprovam geração por IA.' };
  return { classe: '', titulo: 'Nenhuma marca de IA encontrada no arquivo', resumo: 'Isso não comprova autenticidade: marcas são facilmente removidas (inclusive por WhatsApp e redes sociais) e marcas d’água invisíveis, como o SynthID do Google, não são detectáveis aqui.' };
}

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
