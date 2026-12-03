// Número único de processo (CNJ, Resolução 65/2008): NNNNNNN-DD.AAAA.J.TR.OOOO

export function somenteDigitos(valor: unknown): string {
  return String(valor ?? "").replace(/\D/g, "");
}

/** Confere o dígito verificador (módulo 97). */
export function numeroValido(numero: string): boolean {
  if (!/^\d{20}$/.test(numero)) return false;
  const n = numero.slice(0, 7);
  const dd = numero.slice(7, 9);
  const resto = numero.slice(9); // AAAA J TR OOOO
  return BigInt(n + resto + dd) % 97n === 1n;
}

export function formatarNumero(numero: string): string {
  const d = somenteDigitos(numero);
  if (d.length !== 20) return numero;
  return `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d.slice(13, 14)}.${d.slice(14, 16)}.${d.slice(16)}`;
}

// Ordem dos códigos TR para tribunais estaduais e eleitorais (01 = AC … 27 = TO)
const UFS = ["ac", "al", "ap", "am", "ba", "ce", "dft", "es", "go", "ma", "mt", "ms", "mg", "pa", "pb", "pr",
  "pe", "pi", "rj", "rn", "rs", "ro", "rr", "sc", "se", "sp", "to"];
const TJM: Record<string, string> = { "13": "tjmmg", "21": "tjmrs", "26": "tjmsp" };

/** Alias do endpoint da API Pública do DataJud para o tribunal do processo, ou null. */
export function aliasDatajud(numero: string): string | null {
  const j = numero.slice(13, 14);
  const tr = numero.slice(14, 16);
  const trNum = parseInt(tr, 10);
  const uf = UFS[trNum - 1];
  switch (j) {
    case "8": return uf ? (uf === "dft" ? "tjdft" : `tj${uf}`) : null;
    case "6": return tr === "00" ? "tse" : uf ? `tre-${uf}` : null;
    case "4": return trNum >= 1 && trNum <= 6 ? `trf${trNum}` : null;
    case "5": return tr === "00" ? "tst" : trNum >= 1 && trNum <= 24 ? `trt${trNum}` : null;
    case "9": return TJM[tr] ?? null;
    case "3": return "stj";
    case "7": return "stm";
    default: return null; // STF (J=1) e CNJ (J=2) não estão na API Pública
  }
}

/** Sigla do tribunal para exibição (TJSP, TRF3, TRE-SP…). */
export function siglaTribunal(alias: string): string {
  return alias.toUpperCase();
}
