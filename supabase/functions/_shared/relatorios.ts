// Relatórios em PDF gerados pelo bot (mesmo conteúdo dos relatórios do app).
import { limpar, Relatorio } from "./pdf.ts";
import { dataHoraBrasilia, dataHoraUtc, type ResultadoRede } from "./rede.ts";
import type { AnaliseMidia } from "./midia.ts";
import { categoria, detalhesTexto, FLUXOS, type ResultadoContas } from "./contas.ts";
import { categoriaUsuario, type ResultadoUsuario } from "./usuario.ts";

export interface Usuario {
  nome: string | null;
  cargo: string | null;
  departamento: string | null;
  unidade_nome: string | null;
  unidade_div: string | null;
}

const cab = (u: Usuario) => ({ departamento: u.departamento, divisao: u.unidade_div, unidade: u.unidade_nome });
const quem = (u: Usuario) => `${u.nome || "[nome]"}, ${u.cargo || "[cargo]"}`;
const kb = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1).replace(".", ",")} KB` : `${(n / 1048576).toFixed(1).replace(".", ",")} MB`;

export async function relatorioRede(r: ResultadoRede, u: Usuario, anexo = true): Promise<Uint8Array> {
  const pdf = await Relatorio.criar(cab(u), "Relatório de consulta a registros públicos de internet");
  const tipo = { ip: "endereço IP", dominio: "domínio", email: "endereço de e-mail" }[r.tipo];
  pdf.paragrafo(`Em ${dataHoraBrasilia(r.consultadoEm)} (horário de Brasília; ${dataHoraUtc(r.consultadoEm)}), ${quem(u)}, consultou registros públicos de internet sobre o ${tipo} ${r.alvo}, por meio do bot do PlantãoCheck no Telegram, com o resultado abaixo.`);
  pdf.secao(`1. Resultado — ${r.titulo}`);
  pdf.tabela(r.pares, [32, 68]);
  if (r.avisos.length) for (const a of r.avisos) pdf.paragrafo("Observação: " + a, { tam: 9 });
  pdf.secao("2. Fontes consultadas");
  pdf.tabela([["Fonte", "Endereço consultado", "Resposta (horário de Brasília e SHA-256)"],
    ...r.fontes.map((f) => [f.rotulo, f.final, `${dataHoraBrasilia(f.quando)}\n${f.hash}`])], [26, 34, 40], { cabecalho: true, tam: 8, mono: [2] });
  pdf.paragrafo("O hash SHA-256 identifica exatamente a resposta recebida de cada fonte no momento da consulta. Os registros podem ser atualizados pelos titulares; por isso a conferência posterior pode mostrar dados diferentes." + (anexo ? " As respostas completas seguem em anexo." : ""), { tam: 9 });
  if (r.conferir.length) { pdf.secao("3. Conferência", 150); pdf.qrCodes(r.conferir); }
  pdf.assinatura(u.nome || "[nome]", u.cargo || "[cargo]");
  pdf.notas("Notas sobre a ferramenta", [
    "Relatório gerado pelo bot do PlantãoCheck, aplicativo web de apoio operacional independente, a partir de consulta automática a serviços públicos: RDAP (Registro.br, LACNIC, ARIN e demais registros regionais), ipinfo.io e DNS público do Google.",
    "A localização de IP é estimativa comercial e não indica o endereço do usuário. A identificação do assinante depende de dados do provedor, obtidos por requisição ou ordem judicial, com data, hora, fuso e porta lógica.",
  ]);
  if (anexo) {
    pdf.quebraDePagina();
    pdf.paragrafo("Anexo — respostas completas das fontes", { negrito: true });
    for (const f of r.fontes) {
      let corpo = f.bruto;
      try { corpo = JSON.stringify(JSON.parse(f.bruto), null, 1); } catch { /* texto */ }
      if (corpo.length > 15000) corpo = corpo.slice(0, 15000) + "\n[… trecho omitido; a resposta completa é identificada pelo hash]";
      pdf.anexo(`${f.rotulo} — ${f.final}`, corpo);
    }
  }
  return await pdf.salvar();
}

export async function relatorioMidia(a: AnaliseMidia, u: Usuario): Promise<Uint8Array> {
  const pdf = await Relatorio.criar(cab(u), "Relatório de análise de metadados e sinais de manipulação");
  const agora = new Date();
  pdf.paragrafo(`Análise realizada em ${dataHoraBrasilia(agora)} (horário de Brasília) por ${quem(u)}, por meio do bot do PlantãoCheck no Telegram, sobre o arquivo recebido como documento, sem compressão.`);
  pdf.secao("1. Metodologia");
  [
    "Integridade: cálculo do hash SHA-256 sobre o conteúdo integral do arquivo recebido.",
    "Formato: identificação do formato real pela assinatura binária do arquivo (bytes iniciais) e comparação com a extensão do nome.",
    "Metadados: leitura dos blocos EXIF, XMP, IPTC e ICC com a biblioteca de código aberto exifr (versão 7.1.3) e, em vídeos MP4/MOV, do cabeçalho de criação (átomo mvhd) e dos metadados QuickTime.",
    "Sinais de edição: campo Software, divergência entre datas, qualidade JPEG estimada pela tabela de quantização (método libjpeg) e indícios de captura de tela.",
    "Sinais de inteligência artificial: busca, no início (até 4 MB) e no final (1 MB) do arquivo, do campo IPTC digitalSourceType, de manifesto C2PA e seu gerador, de parâmetros de geração em blocos de texto PNG (Stable Diffusion, ComfyUI) e de nomes de geradores e aplicativos de edição com IA.",
  ].forEach((t, i) => pdf.paragrafo(`${i + 1}. ${t}`, { tam: 9, recuo: 6, espaco: 2 }));
  pdf.secao("2. Resultado");
  pdf.tabela([["Arquivo", a.nome], ["Tamanho", kb(a.tamanho)], ["SHA-256", a.hash], ...a.campos], [32, 68]);
  pdf.paragrafo(`Inteligência artificial: ${a.veredito.titulo}.`, { negrito: true, tam: 10 });
  if (a.sinais.length) for (const s of a.sinais) pdf.paragrafo("• " + s.texto, { tam: 9, recuo: 6, espaco: 2 });
  else pdf.paragrafo(a.veredito.resumo, { tam: 9 });
  if (a.alertas.length) {
    pdf.paragrafo("Observações:", { negrito: true, tam: 9.5, espaco: 2 });
    for (const al of a.alertas) pdf.paragrafo("• " + al.texto, { tam: 9, recuo: 6, espaco: 2 });
  }
  if (a.gps) pdf.paragrafo(`Mapa: https://www.google.com/maps?q=${a.gps.lat},${a.gps.lon}`, { tam: 9 });
  pdf.assinatura(u.nome || "[nome]", u.cargo || "[cargo]");
  pdf.notas("Notas sobre a ferramenta", [
    "Relatório gerado pelo bot do PlantãoCheck, aplicativo web de apoio operacional independente. O arquivo foi recebido pelo Telegram e processado em memória, sem ser gravado.",
    "A ferramenta examina apenas marcas gravadas no arquivo (metadados e manifestos) e não analisa o conteúdo visual. A ausência de marcas não comprova autenticidade: elas são facilmente removidas, inclusive por aplicativos de mensagem e redes sociais, e marcas d’água invisíveis (como o SynthID, do Google) não são detectáveis por este método.",
    "A qualidade JPEG é estimativa. Para análise de nível de erro (ELA) e visualização da miniatura embutida, use a ferramenta Metadados e sinais de IA do app.",
    "Em caso relevante, recomenda-se o encaminhamento do arquivo original para exame pericial.",
  ]);
  return await pdf.salvar();
}

export async function relatorioContas(r: ResultadoContas, u: Usuario): Promise<Uint8Array> {
  const pdf = await Relatorio.criar(cab(u), "Relatório de verificação de contas vinculadas a e-mail");
  const ini = new Date(r.inicio), fim = new Date(r.fim);
  const enc = r.sites.filter((s) => s.veredito === "encontrado"), nao = r.sites.filter((s) => s.veredito === "nao");
  const inc = r.sites.filter((s) => s.veredito !== "encontrado" && s.veredito !== "nao");
  let n = 0;
  pdf.paragrafo(`Em ${dataHoraBrasilia(ini)} (horário de Brasília), ${quem(u)}, verificou, por meio do bot do PlantãoCheck no Telegram, em quais serviços de internet o endereço de e-mail ${r.email} possui cadastro, com o resultado abaixo.`);
  pdf.secao(`${++n}. Metodologia`);
  pdf.paragrafo(`A verificação foi feita a partir do servidor do PlantãoCheck, sem login, nas páginas públicas de cadastro e de entrada de ${r.sites.length} serviços. Cada serviço informa, ao receber o e-mail, se ele já está em uso. Quando o serviço indicou cadastro, a mesma consulta foi repetida com um e-mail inventado do mesmo domínio (prova de controle); se o serviço também indicou cadastro para o e-mail inventado, o resultado foi descartado como inconclusivo. Nenhuma verificação envia mensagem ou código ao titular. O motor de verificação é o do projeto de código aberto MailAccess (licença MIT), adaptado ao PlantãoCheck.`);
  pdf.paragrafo("Complementam a verificação: perfil público vinculado ao e-mail no Gravatar e no GitHub, chave PGP publicada em keys.openpgp.org, presença em vazamentos de dados públicos (XposedOrNot), registro de infecção por programa ladrão de senhas (Hudson Rock) e servidores de e-mail do domínio (DNS).");
  pdf.secao(`${++n}. Resumo`);
  pdf.tabela([
    ["Cadastros encontrados", `${enc.length} de ${r.sites.length} serviços verificados`],
    ["Sem cadastro", String(nao.length)],
    ["Sem resposta conclusiva", String(inc.length)],
    ...(r.dominio ? [["Provedor do e-mail", r.dominio.provedor + (r.dominio.descartavel ? " — domínio de e-mail descartável" : "")], ["Servidores de e-mail (MX)", r.dominio.mx.join(", ") || "nenhum"]] : []),
    ["Período da consulta", `${dataHoraBrasilia(ini)} a ${dataHoraBrasilia(fim)}`],
  ], [32, 68]);
  pdf.secao(`${++n}. Cadastros encontrados`);
  if (enc.length) {
    pdf.tabela([["Serviço", "Categoria", "Forma de verificação", "Dados informados pelo serviço"],
      ...enc.map((s) => [s.dominio, categoria(s.categoria), FLUXOS[s.fluxo] || "consulta pública", detalhesTexto(s.detalhes, "\n") || "—"])], [25, 19, 20, 36], { cabecalho: true });
  } else pdf.paragrafo("Nenhum cadastro encontrado nos serviços que responderam.");
  if (r.achados.length) {
    pdf.secao(`${++n}. Perfis públicos e exposição`);
    for (const a of r.achados) {
      pdf.paragrafo(`${a.titulo}${a.url ? ` — ${a.url}` : ""}`, { negrito: true, tam: 10, espaco: 3 });
      const linhas = a.itens.map(([k, v]) => [k, v]);
      // listas longas vão em parágrafo: uma linha de tabela não pode passar de uma página
      const longa = (a.lista?.length ?? 0) > 12;
      if (a.lista?.length && !longa) linhas.push(["Registros", a.lista.join("\n")]);
      pdf.tabela(linhas, [32, 68]);
      if (longa) pdf.paragrafo(a.modulo === "xposedornot" ? a.lista!.join(", ") + "." : a.lista!.map((x) => "• " + x).join("\n"), { tam: 8.5 });
    }
  }
  pdf.secao(`${++n}. Serviços sem resposta conclusiva`);
  pdf.paragrafo((inc.map((s) => s.dominio).join(", ") || "nenhum") + ".", { tam: 8.5 });
  pdf.paragrafo("Bloqueio contra robôs, limite de consultas, alteração do serviço ou resposta igual para qualquer e-mail. O resultado não indica nem descarta cadastro.", { tam: 9 });
  pdf.assinatura(u.nome || "[nome]", u.cargo || "[cargo]");
  pdf.notas("Notas sobre a ferramenta", [
    "Relatório gerado pelo bot do PlantãoCheck, aplicativo web de apoio operacional, a partir de consultas automáticas a páginas públicas.",
    "Cadastro encontrado indica que o e-mail foi usado para criar uma conta no serviço; não identifica quem a utiliza, o nome do perfil nem a data de criação.",
    "Os serviços alteram suas páginas com frequência; a mesma consulta feita em outro momento pode ter resultado diferente.",
    "Para dados cadastrais, registros de acesso e conteúdo, recomenda-se a requisição formal ao provedor do serviço, nos termos do Marco Civil da Internet.",
  ]);
  return await pdf.salvar();
}

export async function relatorioUsuario(r: ResultadoUsuario, u: Usuario): Promise<Uint8Array> {
  const pdf = await Relatorio.criar(cab(u), "Relatório de verificação de perfis por nome de usuário");
  const ini = new Date(r.inicio), fim = new Date(r.fim);
  const enc = r.sites.filter((s) => s.veredito === "encontrado").sort((a, b) => Number(b.br) - Number(a.br) || a.nome.localeCompare(b.nome));
  const nao = r.sites.filter((s) => s.veredito === "nao");
  const inc = r.sites.filter((s) => s.veredito === "inconclusivo" || s.veredito === "nao_verificado");
  let n = 0;
  pdf.paragrafo(`Em ${dataHoraBrasilia(ini)} (horário de Brasília), ${quem(u)}, verificou, por meio do bot do PlantãoCheck no Telegram, em quais serviços de internet existe perfil público com o nome de usuário "${r.usuario}", com o resultado abaixo.`);
  pdf.secao(`${++n}. Metodologia`);
  pdf.paragrafo(`A verificação foi feita a partir do servidor do PlantãoCheck, sem login, acessando o endereço público do perfil em ${r.sites.length} serviços e comparando a resposta com as marcas de perfil existente e inexistente de cada serviço. Quando o serviço indicou perfil, a consulta foi repetida com um nome de usuário inventado (prova de controle); se também houve indicação de perfil, o resultado foi descartado como inconclusivo. A base de serviços e as regras de detecção são as do projeto de código aberto Maigret (licença MIT), adaptadas ao PlantãoCheck.`);
  pdf.secao(`${++n}. Resumo`);
  pdf.tabela([
    ["Perfis encontrados", `${enc.length} de ${r.sites.length} serviços verificados`],
    ["Sem perfil", String(nao.length)],
    ["Sem resposta conclusiva", String(inc.length)],
    ["Período da consulta", `${dataHoraBrasilia(ini)} a ${dataHoraBrasilia(fim)}`],
  ], [32, 68]);
  pdf.secao(`${++n}. Perfis encontrados`, 60);
  if (enc.length) {
    pdf.tabela([["Serviço", "Categoria", "Endereço do perfil"], ...enc.map((s) => [s.nome + (s.br ? " (BR)" : ""), categoriaUsuario(s.tags), s.url])], [24, 18, 58], { cabecalho: true });
  } else pdf.paragrafo("Nenhum perfil encontrado nos serviços que responderam.");
  pdf.secao(`${++n}. Serviços sem resposta conclusiva`);
  pdf.paragrafo((inc.map((s) => s.nome + (s.controle ? "*" : "")).join(", ") || "nenhum") + ".", { tam: 8.5 });
  pdf.paragrafo("Bloqueio contra robôs, limite de consultas, tempo esgotado ou resposta igual para qualquer nome de usuário. O resultado não indica nem descarta perfil. * Descartado pela prova de controle.", { tam: 9 });
  pdf.assinatura(u.nome || "[nome]", u.cargo || "[cargo]");
  pdf.notas("Notas sobre a ferramenta", [
    "Relatório gerado pelo bot do PlantãoCheck, aplicativo web de apoio operacional, a partir de consultas automáticas a páginas públicas.",
    "Perfil encontrado indica apenas que o nome de usuário existe no serviço. Pessoas diferentes podem usar o mesmo apelido: a vinculação ao investigado depende de análise do conteúdo de cada perfil (foto, nome, contatos, localidade).",
    "Os perfis podem ser alterados ou apagados a qualquer momento; para uso como prova, preserve as páginas (captura com data e URL, ata notarial ou ferramenta de preservação).",
    "Para dados cadastrais, registros de acesso e conteúdo, recomenda-se a requisição formal ao provedor do serviço, nos termos do Marco Civil da Internet.",
  ]);
  return await pdf.salvar();
}

export { limpar };
