// Gerador simples de relatórios em PDF (A4) para o bot: cabeçalho institucional,
// parágrafos, tabelas, QR codes, assinatura e notas. Usa pdf-lib (MIT) e
// qrcode-generator (MIT), sem dependência de navegador.
import { PDFDocument, type PDFFont, type PDFImage, type PDFPage, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";
import qrcode from "npm:qrcode-generator@1.4.4";

export interface Cabecalho { departamento?: string | null; divisao?: string | null; unidade?: string | null }

const A4: [number, number] = [595.28, 841.89];
const M = 56; // margem
const PRETO = rgb(0, 0, 0), CINZA = rgb(0.35, 0.35, 0.35);
const APP_URL = Deno.env.get("APP_URL") || "https://gabriel-mvl.github.io/plantao-check/";

let brasaoBytes: Uint8Array | null | undefined;
async function brasao(): Promise<Uint8Array | null> {
  if (brasaoBytes !== undefined) return brasaoBytes;
  try {
    const r = await fetch(new URL("icons/brasao-pcsp.png", APP_URL), { signal: AbortSignal.timeout(8_000) });
    brasaoBytes = r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch { brasaoBytes = null; }
  return brasaoBytes;
}

// As fontes padrão do PDF usam a codificação WinAnsi: troca o que não existe nela.
const TROCAS: Record<string, string> = { "−": "-", "‐": "-", "→": "->", "≈": "~", "×": "x", "✓": "v", " ": " " };
export function limpar(s: unknown): string {
  return String(s ?? "").replace(/[^\n\x20-\x7e -ÿ–—‘’“”•…€‚„†‡ˆ‰Š‹ŒŽ˜™š›œžŸ]/g, (c) => TROCAS[c] ?? "");
}

export class Relatorio {
  private doc!: PDFDocument;
  private f!: PDFFont; private fb!: PDFFont; private fm!: PDFFont;
  private pg!: PDFPage;
  private y = 0;
  private imgBrasao: PDFImage | null = null;
  private constructor(private cab: Cabecalho, private titulo: string) {}

  static async criar(cab: Cabecalho, titulo: string): Promise<Relatorio> {
    const r = new Relatorio(cab, titulo);
    r.doc = await PDFDocument.create();
    r.doc.setTitle(limpar(titulo)); r.doc.setCreator("PlantãoCheck"); r.doc.setProducer("PlantãoCheck");
    r.f = await r.doc.embedFont(StandardFonts.Helvetica);
    r.fb = await r.doc.embedFont(StandardFonts.HelveticaBold);
    r.fm = await r.doc.embedFont(StandardFonts.Courier);
    const b = await brasao();
    if (b) { try { r.imgBrasao = await r.doc.embedPng(b); } catch { r.imgBrasao = null; } }
    r.novaPagina(true);
    return r;
  }

  private get largura() { return A4[0] - 2 * M; }

  private novaPagina(primeira = false) {
    this.pg = this.doc.addPage(A4);
    this.y = A4[1] - M;
    if (!primeira) return;
    const linhas = ["Secretaria da Segurança Pública", "POLÍCIA CIVIL DO ESTADO DE SÃO PAULO", this.cab.departamento, this.cab.divisao, this.cab.unidade].filter(Boolean) as string[];
    let x = M;
    if (this.imgBrasao) {
      const h = 62, w = h * this.imgBrasao.width / this.imgBrasao.height;
      this.pg.drawImage(this.imgBrasao, { x: M, y: this.y - h + 4, width: w, height: h });
      x = M + w + 12;
    }
    linhas.forEach((l, i) => {
      this.pg.drawText(limpar(l), { x, y: this.y - 8 - i * 11.5, size: 8.5, font: i === 1 ? this.fb : this.f, color: PRETO });
    });
    this.y -= Math.max(70, 12 + linhas.length * 11.5);
    this.pg.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 1.2, color: PRETO });
    this.y -= 24;
    const t = limpar(this.titulo.toUpperCase());
    const w = this.fb.widthOfTextAtSize(t, 11.5);
    this.pg.drawText(t, { x: (A4[0] - w) / 2, y: this.y, size: 11.5, font: this.fb });
    this.y -= 22;
  }

  private garantir(altura: number) { if (this.y - altura < M + 24) this.novaPagina(); }

  private quebrar(texto: string, fonte: PDFFont, tam: number, largura: number): string[] {
    const saida: string[] = [];
    for (const par of limpar(texto).split("\n")) {
      let linha = "";
      for (const palavra of par.split(/\s+/)) {
        // palavras muito longas (URLs, hashes) são cortadas
        let p = palavra;
        while (fonte.widthOfTextAtSize(p, tam) > largura) {
          let k = p.length; while (k > 1 && fonte.widthOfTextAtSize(p.slice(0, k), tam) > largura) k--;
          if (linha) { saida.push(linha); linha = ""; }
          saida.push(p.slice(0, k)); p = p.slice(k);
        }
        const teste = linha ? `${linha} ${p}` : p;
        if (fonte.widthOfTextAtSize(teste, tam) > largura && linha) { saida.push(linha); linha = p; } else linha = teste;
      }
      saida.push(linha);
    }
    return saida;
  }

  paragrafo(texto: string, o: { tam?: number; negrito?: boolean; cor?: ReturnType<typeof rgb>; recuo?: number; espaco?: number } = {}) {
    const tam = o.tam ?? 10, fonte = o.negrito ? this.fb : this.f, rec = o.recuo ?? 0;
    for (const l of this.quebrar(texto, fonte, tam, this.largura - rec)) {
      this.garantir(tam + 4);
      this.pg.drawText(l, { x: M + rec, y: this.y, size: tam, font: fonte, color: o.cor ?? PRETO });
      this.y -= tam * 1.38;
    }
    this.y -= o.espaco ?? 5;
  }

  /** Título de seção; "minimo" mantém junto o conteúdo que vem logo depois. */
  secao(t: string, minimo = 40) { this.garantir(minimo + 20); this.y -= 4; this.paragrafo(t, { negrito: true, tam: 10.5, espaco: 3 }); }

  /** Tabela de duas colunas (rótulo e valor) ou várias colunas com larguras relativas. */
  tabela(linhas: string[][], larguras: number[], o: { cabecalho?: boolean; tam?: number; mono?: number[] } = {}) {
    const tam = o.tam ?? 9, total = larguras.reduce((a, b) => a + b, 0);
    const ws = larguras.map((l) => (l / total) * this.largura);
    linhas.forEach((cols, i) => {
      const negrito = o.cabecalho && i === 0;
      const conteudo = cols.map((c, j) => this.quebrar(c, o.mono?.includes(j) && !negrito ? this.fm : (negrito || (ws.length === 2 && j === 0) ? this.fb : this.f), o.mono?.includes(j) && !negrito ? tam - 1 : tam, ws[j] - 8));
      const h = Math.max(...conteudo.map((c) => c.length)) * tam * 1.3 + 6;
      this.garantir(h);
      let x = M;
      conteudo.forEach((c, j) => {
        this.pg.drawRectangle({ x, y: this.y - h + tam, width: ws[j], height: h, borderColor: PRETO, borderWidth: 0.6 });
        const fonte = o.mono?.includes(j) && !negrito ? this.fm : (negrito || (ws.length === 2 && j === 0) ? this.fb : this.f);
        c.forEach((l, k) => this.pg.drawText(l, { x: x + 4, y: this.y - 1 - k * tam * 1.3, size: o.mono?.includes(j) && !negrito ? tam - 1 : tam, font: fonte }));
        x += ws[j];
      });
      this.y -= h;
    });
    this.y -= 10;
  }

  qrCodes(itens: { rotulo: string; url: string }[]) {
    if (!itens.length) return;
    const lado = 92, h = lado + 52;
    this.garantir(h);
    const w = this.largura / itens.length;
    itens.forEach((it, i) => {
      const qr = qrcode(0, "M"); qr.addData(it.url); qr.make();
      const n = qr.getModuleCount(), cel = lado / n;
      const x0 = M + i * w + (w - lado) / 2, y0 = this.y - lado;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) this.pg.drawRectangle({ x: x0 + c * cel, y: y0 + (n - 1 - r) * cel, width: cel + 0.05, height: cel + 0.05, color: PRETO });
      }
      const rot = limpar(it.rotulo), rw = this.fb.widthOfTextAtSize(rot, 8.5);
      this.pg.drawText(rot, { x: M + i * w + (w - rw) / 2, y: y0 - 12, size: 8.5, font: this.fb });
      this.quebrar(it.url, this.f, 6.5, w - 10).slice(0, 3).forEach((l, k) => {
        const lw = this.f.widthOfTextAtSize(l, 6.5);
        this.pg.drawText(l, { x: M + i * w + (w - lw) / 2, y: y0 - 22 - k * 8, size: 6.5, font: this.f, color: CINZA });
      });
    });
    this.y -= h + 6;
  }

  assinatura(nome: string, cargo: string) {
    this.garantir(70);
    this.y -= 30;
    const linha = "________________________________";
    const c = (t: string, f: PDFFont, s: number) => { const w = f.widthOfTextAtSize(t, s); this.pg.drawText(t, { x: (A4[0] - w) / 2, y: this.y, size: s, font: f }); this.y -= s * 1.4; };
    c(linha, this.f, 10); c(limpar(nome), this.fb, 10); c(limpar(cargo), this.f, 9.5);
    this.y -= 6;
  }

  notas(titulo: string, itens: string[]) {
    this.garantir(40);
    this.pg.drawLine({ start: { x: M, y: this.y }, end: { x: A4[0] - M, y: this.y }, thickness: 0.6, color: PRETO });
    this.y -= 12;
    this.paragrafo(titulo, { negrito: true, tam: 8.5, espaco: 2 });
    for (const it of itens) this.paragrafo("• " + it, { tam: 8, recuo: 6, espaco: 1, cor: rgb(0.15, 0.15, 0.15) });
  }

  anexo(titulo: string, texto: string) {
    this.paragrafo(titulo, { negrito: true, tam: 8.5, espaco: 2 });
    for (const l of this.quebrar(texto, this.fm, 6.5, this.largura)) {
      this.garantir(9);
      this.pg.drawText(l, { x: M, y: this.y, size: 6.5, font: this.fm, color: rgb(0.1, 0.1, 0.1) });
      this.y -= 8;
    }
    this.y -= 8;
  }

  quebraDePagina() { this.novaPagina(); }

  async salvar(): Promise<Uint8Array> {
    const paginas = this.doc.getPages();
    paginas.forEach((p, i) => {
      const rod = limpar(`${this.cab.unidade ? this.cab.unidade + " · " : ""}Gerado pelo PlantãoCheck · página ${i + 1} de ${paginas.length}`);
      const w = this.f.widthOfTextAtSize(rod, 7.5);
      p.drawLine({ start: { x: M, y: M - 6 }, end: { x: A4[0] - M, y: M - 6 }, thickness: 0.5, color: CINZA });
      p.drawText(rod, { x: (A4[0] - w) / 2, y: M - 18, size: 7.5, font: this.f, color: CINZA });
    });
    return await this.doc.save();
  }
}
