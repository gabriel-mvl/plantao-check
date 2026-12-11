// Análise de foto ou vídeo enviado ao bot: mesma lógica do app (js/midia-nucleo.js),
// com o exifr (MIT) rodando no servidor. O arquivo é processado em memória e não é gravado.
import exifr from "npm:exifr@7.1.3";
import {
  MD_OPCOES_EXIFR, mdFormato, mdMontarAnalise, mdTemGps, mdVeredito, mdVideoBytes,
} from "./gerado/midia-nucleo.js";
import { sha256Hex } from "./rede.ts";

export interface AnaliseMidia {
  nome: string;
  tamanho: number;
  hash: string;
  formato: { fmt: string };
  campos: [string, string][];
  alertas: { nivel: string; texto: string }[];
  sinais: { nivel: string; texto: string }[];
  veredito: { classe: string; titulo: string; resumo: string };
  gps: { lat: number; lon: number } | null;
}

const MB = 1048576;

export async function analisarMidia(bytes: Uint8Array, nome: string, mime: string): Promise<AnaliseMidia> {
  const cab = bytes.subarray(0, Math.min(bytes.length, 4 * MB));
  const cauda = bytes.length > 4 * MB ? bytes.subarray(Math.max(4 * MB, bytes.length - MB)) : new Uint8Array(0);
  const formato = mdFormato(cab);
  const ehVideo = formato.video || /^video\//.test(mime);
  // deno-lint-ignore no-explicit-any
  const entrada: any = { nome, mime, cab, cauda, grupos: {}, gps: null, dim: null, video: null, miniaturaDim: null };
  if (ehVideo) {
    const v = {};
    mdVideoBytes(bytes.subarray(0, Math.min(bytes.length, 6 * MB)), v);
    if (bytes.length > 6 * MB) mdVideoBytes(bytes.subarray(bytes.length - 6 * MB), v);
    entrada.video = v;
  } else {
    try { entrada.grupos = await exifr.parse(bytes, MD_OPCOES_EXIFR) || {}; } catch { entrada.grupos = {}; }
    try { entrada.gps = await exifr.gps(bytes); } catch { entrada.gps = null; }
    // dimensões sem decodificar a imagem: EXIF ou cabeçalho PNG
    // deno-lint-ignore no-explicit-any
    const g: any = entrada.grupos;
    const w = g?.exif?.ExifImageWidth || g?.ihdr?.ImageWidth || g?.ifd0?.ImageWidth;
    const h = g?.exif?.ExifImageHeight || g?.ihdr?.ImageHeight || g?.ifd0?.ImageHeight;
    if (w && h) entrada.dim = { w, h };
    else if (formato.fmt === "PNG" && cab.length > 24) {
      const dv = new DataView(cab.buffer, cab.byteOffset);
      entrada.dim = { w: dv.getUint32(16), h: dv.getUint32(20) };
    }
  }
  // deno-lint-ignore no-explicit-any
  const it: any = mdMontarAnalise(entrada);
  return {
    nome, tamanho: bytes.length, hash: await sha256Hex(bytes), formato: it.formato,
    campos: it.campos, alertas: it.alertas, sinais: it.sinais, veredito: mdVeredito(it),
    gps: mdTemGps(it.d) ? { lat: it.d.lat, lon: it.d.lon } : null,
  };
}
