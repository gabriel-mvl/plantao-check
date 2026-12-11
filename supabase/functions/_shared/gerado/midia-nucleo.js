// ARQUIVO GERADO por scripts/sincronizar-bot.mjs a partir de js/midia-nucleo.js. Não edite aqui.
// deno-lint-ignore-file
/* ============================================================
   PLANTÃO CHECK — Núcleo da análise de mídia
   Funções puras (sem DOM), usadas pelo app (Metadados e sinais de IA)
   e pelo bot do Telegram. Fonte única: o bot usa uma cópia gerada por
   scripts/sincronizar-bot.mjs. Não use window/document aqui.
   ============================================================ */

/** Converte bytes em texto latin1 e extrai as sequências legíveis (como o comando strings). */
function mdTextoBruto(cab, cauda) {
  const dec = new TextDecoder('latin1');
  const txt = dec.decode(cab) + '\n' + (cauda && cauda.length ? dec.decode(cauda) : '');
  const strings = (txt.match(/[\x20-\x7e\xa0-\xff\t\n]{6,}/g) || []).join('\n');
  return { txt, strings };
}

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

/** Lê de um trecho de vídeo MP4/MOV a data de criação (átomo mvhd) e os metadados da Apple (ISO 6709). */
function mdVideoBytes(buf, r = {}) {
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
  if (loc && r.lat == null) { r.lat = parseFloat(loc[1]); r.lon = parseFloat(loc[2]); }
  const cd = txt.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{4}/);
  if (cd && !r.dataApple) r.dataApple = cd[0];
  const mk = txt.match(/com\.apple\.quicktime\.model[\s\S]{0,200}?(iPhone[ \w,]{0,20})/);
  if (mk && !r.modelo) r.modelo = mk[1].trim();
  const sw = txt.match(/com\.apple\.quicktime\.software[\s\S]{0,120}?(\d{1,2}\.\d(?:\.\d)?)/);
  if (sw && !r.software) r.software = 'iOS ' + sw[1];
  return r;
}

/** Opções de leitura do exifr usadas pelo app e pelo bot. */
const MD_OPCOES_EXIFR = { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: true, ifd1: true, jfif: true, ihdr: true, interop: true, makerNote: false, userComment: true, mergeOutput: false, translateValues: true, reviveValues: true };

function mdUtc(dt) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(dt.getUTCDate())}/${p(dt.getUTCMonth() + 1)}/${dt.getUTCFullYear()} ${p(dt.getUTCHours())}:${p(dt.getUTCMinutes())}:${p(dt.getUTCSeconds())} UTC`;
}
function mdBrasilia(dt) {
  return dt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/**
 * Monta a análise de um arquivo a partir do que foi lido dele.
 * e = { nome, mime, cab (até 4 MB iniciais), cauda (último 1 MB), grupos (exifr, mergeOutput:false),
 *       gps ({latitude, longitude}), dim ({w,h} da imagem decodificada), video (mdVideoBytes), miniaturaDim ({w,h}) }
 */
function mdMontarAnalise(e) {
  const ext = (String(e.nome || '').includes('.') ? e.nome.split('.').pop() : '').toLowerCase();
  const { txt, strings } = mdTextoBruto(e.cab, e.cauda);
  const formato = mdFormato(e.cab);
  const cab = e.cab;
  const ehVideo = !!(formato.video || /^video\//.test(e.mime || ''));
  const it = { formato, ext, ehVideo, campos: [], alertas: [], sinais: mdSinaisIA(txt, strings, mdTextosPng(cab)), grupos: {}, d: {} };

  if (formato.ext.length && ext && !formato.ext.includes(ext)) it.alertas.push({ nivel: 'warn', texto: `A extensão “.${ext}” não corresponde ao conteúdo real do arquivo (${formato.fmt}). O arquivo foi renomeado ou convertido.` });

  if (ehVideo) {
    const v = e.video || {};
    it.d = v;
    it.campos = [
      ['Formato real', formato.fmt],
      ['Criação do vídeo', v.criacao ? `${mdUtc(v.criacao)} — ${mdBrasilia(v.criacao)} (Brasília)` : ''],
      ['Data gravada pelo iPhone', v.dataApple || ''],
      ['Aparelho', v.modelo || ''],
      ['Sistema', v.software || ''],
      ['Coordenadas GPS', mdTemGps(v) ? `${v.lat.toFixed(6)}, ${v.lon.toFixed(6)}` : ''],
    ];
    if (v.criacao && v.criacao.getUTCFullYear() === 1904) it.alertas.push({ nivel: 'info', texto: 'Data de criação zerada: comum em vídeos reprocessados por aplicativos.' });
  } else {
    const g = e.grupos || {};
    it.grupos = g;
    const m = Object.assign({}, ...Object.entries(g).filter(([k, v]) => k !== 'ifd1' && v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Uint8Array)).map(([, v]) => v));
    const gps = e.gps, dim = e.dim;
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
    const print = /screenshot/i.test(d.comentario || '') || /screenshot|captura de tela|screen ?shot|print[_ -]?tela|Screenshot_\d/i.test(e.nome)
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

    // Miniatura embutida com proporção diferente da imagem
    if (e.miniaturaDim && d.largura && d.altura) {
      const rm = e.miniaturaDim.w / e.miniaturaDim.h, ri = d.largura / d.altura;
      if (Math.min(Math.abs(rm - ri), Math.abs(rm - 1 / ri)) / ri > 0.04) it.alertas.push({ nivel: 'warn', texto: 'A miniatura embutida tem proporção diferente da imagem: a foto pode ter sido recortada ou editada sem atualizar a miniatura, que pode mostrar o conteúdo original. Compare as duas.' });
    }
  }
  it.campos = it.campos.filter(([, v]) => v);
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

function mdVeredito(it) {
  const fortes = it.sinais.filter((s) => s.nivel === 'forte'), ind = it.sinais.filter((s) => s.nivel === 'indicio' || s.nivel === 'fraco');
  if (fortes.length) return { classe: 'danger', titulo: 'Marcas de geração ou alteração por IA encontradas', resumo: 'O próprio arquivo declara uso de ferramenta de inteligência artificial.' };
  if (ind.length) return { classe: 'warn', titulo: 'Indícios de uso de IA ou de edição', resumo: 'Há sinais que merecem verificação, mas que sozinhos não comprovam geração por IA.' };
  return { classe: '', titulo: 'Nenhuma marca de IA encontrada no arquivo', resumo: 'Isso não comprova autenticidade: marcas são facilmente removidas (inclusive por WhatsApp e redes sociais) e marcas d’água invisíveis, como o SynthID do Google, não são detectáveis aqui.' };
}

export { mdTextoBruto, mdFormato, mdQualidadeJpeg, mdTextosPng, mdCborTexto, mdC2paGerador, mdSinaisIA, mdVideoBytes, MD_OPCOES_EXIFR, mdUtc, mdBrasilia, mdMontarAnalise, mdTemGps, mdTextoCampo, mdVeredito };
