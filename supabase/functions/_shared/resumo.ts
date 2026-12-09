// Resumo em linguagem simples feito por regras, sem IA e sem serviços pagos.
// Movimentações: traduz os nomes padronizados da Tabela Processual Unificada
// (TPU/CNJ) usados pelo DataJud. Intimações: procura no texto do DJEN prazos,
// audiências, mandados, decisões e sentenças.
// Nada sai do servidor; só aparece o que está nos dados recebidos.
import type { DadosProcesso, Movimento } from "./datajud.ts";
import type { Comunicacao } from "./djen.ts";

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Ordem importa: a primeira regra que casar explica o movimento.
// prioridade: quanto maior, mais cedo aparece no resumo.
interface Regra { re: RegExp; texto: string | ((m: Movimento, c: string) => string); prioridade: number }

const REGRAS: Regra[] = [
  { re: /mandado/, prioridade: 10, texto: (_m, c) =>
      /prisao/.test(c) ? "Foi expedido mandado de prisão. Confira a situação no BNMP."
      : /soltura/.test(c) ? "Foi expedido alvará ou mandado de soltura."
      : /busca/.test(c) ? "Foi expedido mandado de busca e apreensão."
      : "O juízo expediu um mandado (citação, intimação, prisão ou outro); veja o tipo no sistema do tribunal." },
  { re: /alvara/, prioridade: 10, texto: "Foi expedido alvará (por exemplo, de soltura ou de levantamento de valores)." },
  { re: /prisao preventiva|decretad[ao].*prisao|prisao.*decretad/, prioridade: 10, texto: "O juiz decretou a prisão." },
  { re: /revogad[ao].*prisao|prisao.*revogad|relaxamento/, prioridade: 10, texto: "A prisão foi revogada ou relaxada." },
  { re: /liberdade provisoria/, prioridade: 10, texto: "Houve decisão sobre liberdade provisória." },
  { re: /medida protetiva|medidas protetivas/, prioridade: 9, texto: "Houve decisão sobre medidas protetivas." },
  { re: /recebimento.*denuncia|denuncia.*recebid|recebid[ao] a denuncia/, prioridade: 9, texto: "O juiz recebeu a denúncia: o investigado passa a ser réu e a ação penal começa." },
  { re: /rejeicao.*denuncia|denuncia.*rejeitad/, prioridade: 9, texto: "O juiz rejeitou a denúncia." },
  { re: /oferecimento.*denuncia|denuncia/, prioridade: 7, texto: "O Ministério Público apresentou denúncia." },
  { re: /condena/, prioridade: 9, texto: "Foi proferida sentença condenatória." },
  { re: /absolvi/, prioridade: 9, texto: "Foi proferida sentença absolutória." },
  { re: /extincao da punibilidade|extinta a punibilidade/, prioridade: 9, texto: "Foi declarada extinta a punibilidade: o Estado não pode mais punir pelo fato (por exemplo, prescrição ou morte)." },
  { re: /impronuncia/, prioridade: 9, texto: "Houve impronúncia: o réu não vai a júri por falta de provas suficientes." },
  { re: /pronuncia/, prioridade: 9, texto: "Houve decisão de pronúncia: o réu vai a julgamento pelo Tribunal do Júri." },
  { re: /transito em julgado/, prioridade: 9, texto: "A decisão transitou em julgado: não cabe mais recurso." },
  { re: /sentenca|julgad[ao]|procedente|improcedente/, prioridade: 8, texto: "Foi proferida sentença ou julgamento." },
  { re: /arquivamento|arquivad/, prioridade: 8, texto: "O processo ou inquérito foi arquivado." },
  { re: /desarquiv/, prioridade: 7, texto: "O processo foi desarquivado." },
  { re: /audiencia/, prioridade: 8, texto: (m, c) =>
      /cancelad/.test(c + sem(m.nome)) ? "Uma audiência foi cancelada."
      : /redesignad|remarcad|adiad/.test(c + sem(m.nome)) ? "Uma audiência foi remarcada."
      : /realizad/.test(c + sem(m.nome)) ? "Uma audiência foi realizada."
      : /designad|marcad|agendad/.test(c + sem(m.nome)) ? "Foi marcada uma audiência; confira a data no sistema do tribunal."
      : "Há movimentação de audiência (marcação, realização ou mudança); confira a data no sistema do tribunal." },
  { re: /acordo de nao persecucao|anpp/, prioridade: 8, texto: "Houve movimentação de acordo de não persecução penal (ANPP)." },
  { re: /transacao penal/, prioridade: 8, texto: "Houve movimentação de transação penal." },
  { re: /suspensao condicional/, prioridade: 8, texto: "Houve movimentação de suspensão condicional do processo." },
  { re: /recurso|apelacao|embargos|agravo|habeas/, prioridade: 7, texto: "Houve movimentação de recurso ou habeas corpus." },
  { re: /redistribu|remessa|remetid|declinacao|incompetencia/, prioridade: 6, texto: "O processo foi enviado a outro juízo, órgão ou instância." },
  { re: /baixa definitiva/, prioridade: 6, texto: "O processo recebeu baixa definitiva no juízo." },
  { re: /prazo|vista/, prioridade: 5, texto: "Foi aberto prazo ou vista para alguma das partes se manifestar." },
  { re: /diligencia/, prioridade: 5, texto: "Foram determinadas ou cumpridas diligências." },
  { re: /intimacao|citacao|notificacao/, prioridade: 5, texto: "Alguém foi intimado, citado ou notificado no processo." },
  { re: /decisao|despacho|deferid|indeferid|concedid/, prioridade: 4, texto: "O juiz proferiu despacho ou decisão." },
  { re: /juntada|peticao/, prioridade: 2, texto: "Foram juntados documentos ou petições aos autos." },
  { re: /conclus/, prioridade: 2, texto: "Os autos foram enviados ao juiz para análise (conclusão)." },
  { re: /publicacao|disponibiliza/, prioridade: 2, texto: "Um ato do processo foi publicado no diário oficial." },
  { re: /distribui/, prioridade: 3, texto: "O processo foi distribuído a um juízo." },
];

function explicar(m: Movimento): { texto: string; prioridade: number } | null {
  const nome = sem(m.nome);
  const comp = sem(m.complementos.join(" "));
  for (const r of REGRAS) {
    if (r.re.test(nome) || (r.prioridade >= 9 && r.re.test(comp))) {
      return { texto: typeof r.texto === "string" ? r.texto : r.texto(m, comp), prioridade: r.prioridade };
    }
  }
  return null;
}

/** Junta as explicações das movimentações, das mais importantes para as menos. */
export function resumirMovimentos(movs: Movimento[]): string | null {
  const vistos = new Map<string, number>();
  for (const m of movs) {
    const e = explicar(m);
    if (e && !vistos.has(e.texto)) vistos.set(e.texto, e.prioridade);
  }
  // um mandado de tipo identificado dispensa a frase genérica
  if ([...vistos.keys()].some((t) => /^Foi expedido (mandado|alvará)/.test(t))) {
    for (const t of [...vistos.keys()]) if (t.startsWith("O juízo expediu um mandado")) vistos.delete(t);
  }
  const frases = [...vistos.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  if (!frases.length) return null;
  const mostradas = frases.slice(0, 3);
  if (frases.length > mostradas.length) mostradas.push("Há outras movimentações de rotina.");
  return mostradas.join(" ");
}

/** Situação atual a partir das últimas movimentações (mensagem de cadastro). */
export function situacaoAtual(dados: DadosProcesso, ultimos: Movimento[]): string | null {
  const ultimo = ultimos.at(-1);
  const destaque = [...ultimos].reverse().map(explicar).find((e) => e && e.prioridade >= 8);
  const partes: string[] = [];
  if (dados.classe) partes.push(`Processo da classe "${dados.classe}".`);
  if (destaque) partes.push(`Fato mais relevante entre os recentes: ${destaque.texto.charAt(0).toLowerCase()}${destaque.texto.slice(1)}`);
  const eu = ultimo && explicar(ultimo);
  if (eu && eu.texto !== destaque?.texto) partes.push(`Última movimentação: ${eu.texto.charAt(0).toLowerCase()}${eu.texto.slice(1)}`);
  return partes.length ? partes.join(" ") : null;
}

const NUM_EXTENSO: Record<string, number> = {
  um: 1, dois: 2, tres: 3, cinco: 5, dez: 10, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, sessenta: 60, noventa: 90,
};

/** Destaques do texto de uma comunicação do DJEN. */
export function resumirComunicacao(c: Comunicacao): string | null {
  const t = sem(c.texto.replace(/\s+/g, " "));
  const frases: string[] = [];
  const tipo = sem(c.tipo || "");

  if (/citacao|cite-se/.test(tipo) || /\bcite-se\b/.test(t)) frases.push("É uma citação: a pessoa é chamada a responder ao processo.");
  else if (/edital/.test(tipo)) frases.push("É um edital, publicado quando não se encontra a pessoa ou para dar ciência geral.");

  if (/mandado de prisao/.test(t)) frases.push("O texto menciona mandado de prisão. Confira no BNMP.");
  if (/revog\w* (a )?(prisao|preventiva)|relax\w* (a )?prisao/.test(t)) frases.push("O texto menciona revogação ou relaxamento de prisão.");
  else if (/decreto a prisao|decreto a preventiva|decretacao da prisao/.test(t)) frases.push("O texto menciona decretação de prisão.");
  if (/medidas? protetivas?/.test(t)) frases.push("O texto trata de medidas protetivas.");
  if (/recebo a denuncia/.test(t)) frases.push("O juiz recebeu a denúncia.");
  if (/julgo procedente|condeno/.test(t)) frases.push("Há sentença condenatória ou de procedência.");
  else if (/absolvo|julgo improcedente/.test(t)) frases.push("Há sentença absolutória ou de improcedência.");
  if (/extinta a punibilidade|declaro extinta/.test(t)) frases.push("Foi declarada extinta a punibilidade.");
  if (/arquivamento|arquivem-se/.test(t)) frases.push("Há determinação de arquivamento.");

  const aud = t.match(/audiencia[^.]{0,120}?(\d{1,2}\/\d{1,2}\/\d{2,4})(?:[^.]{0,30}?(\d{1,2})[:h](\d{2}))?/);
  if (aud) frases.push(`Há audiência mencionada para ${aud[1]}${aud[2] ? ` às ${aud[2].padStart(2, "0")}h${aud[3]}` : ""}.`);

  const pz = t.match(/prazo (?:legal )?de (\d{1,3}|[a-z]+)\s*(?:\(\w+\)\s*)?(dias? uteis|dias?|horas)/);
  if (pz) {
    const n = /^\d+$/.test(pz[1]) ? Number(pz[1]) : NUM_EXTENSO[pz[1]];
    if (n) frases.push(`Prazo citado no texto: ${n} ${pz[2].replace("uteis", "úteis")}. Normalmente conta a partir da ciência ou da publicação.`);
  }

  if (!frases.length && !c.texto.trim()) return null;
  if (!frases.length) frases.push("Não foram identificados prazos, audiências ou decisões no texto. Leia a comunicação completa.");
  return frases.slice(0, 4).join(" ");
}
