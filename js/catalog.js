/* ============================================================
   PLANTÃO CHECK — Catálogo de funcionalidades
   Fonte única para menu lateral, página inicial e busca global.
   ============================================================ */

const CATEGORIES = {
  plantao:     { label: 'Plantão',            color: 'var(--cat-plantao)' },
  digital:     { label: 'Investigação digital', color: 'var(--cat-digital)' },
  documentos:  { label: 'Documentos oficiais', color: 'var(--cat-docs)' },
  modelos:     { label: 'Modelos de texto',    color: 'var(--cat-modelos)' },
  ferramentas: { label: 'Consulta e ferramentas', color: 'var(--cat-ferramentas)' },
};

// action: { route } navega · { doc } abre documento · { template } abre modelo · { href } abre em nova aba
const CATALOG = [
  // Investigação digital
  { id: 'osint-extrator', cat: 'digital', icon: 'file-search', title: 'Extrator de dados de texto', sub: 'Telefones, PIX, boletos, CPF/CNPJ, links e carteiras de uma conversa ou arquivo', action: { route: '/digital/extrator' } },
  { id: 'osint-captura', cat: 'digital', icon: 'fingerprint', title: 'Registro de evidência digital', sub: 'Conteúdo da internet, arquivos entregues ou tela de celular, com hash e termo', action: { route: '/digital/evidencia' } },
  { id: 'osint-provedor', cat: 'digital', icon: 'server', title: 'Provedor por IP, domínio ou e-mail', sub: 'Quem responde pelo acesso; ofício, representação e relatório em PDF', action: { route: '/digital/provedor' } },
  { id: 'osint-site', cat: 'digital', icon: 'globe', title: 'Análise de site suspeito', sub: 'Idade, certificados, plataforma, contatos e rastreadores da página', action: { route: '/digital/site' } },
  { id: 'osint-cripto', cat: 'digital', icon: 'key-round', title: 'Carteira de criptomoeda', sub: 'BTC, USDT-TRC20 e ETH: saldo, origem e destino dos valores, ofício à corretora', action: { route: '/digital/cripto' } },
  { id: 'osint-metadados', cat: 'digital', icon: 'image', title: 'Metadados e sinais de IA', sub: 'Data, aparelho, GPS, edição e marcas de imagem gerada por IA', action: { route: '/digital/metadados' } },
  { id: 'osint-plataformas', cat: 'digital', icon: 'gavel', title: 'Requisições às plataformas', sub: 'Canais oficiais, preservação, cadastro e emergência', action: { route: '/digital/plataformas' } },
  { id: 'osint-coleta', cat: 'digital', icon: 'users', title: 'Coleta em redes sociais', sub: 'Extensões de coleta, conferência de hashes e perfis em comum', action: { route: '/digital/coleta' } },
  { id: 'osint-contas', cat: 'digital', icon: 'mail-check', title: 'Contas vinculadas a e-mail', sub: 'Cadastros em ~200 sites, vazamentos e infostealer, com relatório', action: { route: '/osint/contas' } },
  { id: 'osint-usuario', cat: 'digital', icon: 'user-search', title: 'Perfis por nome de usuário', sub: 'Apelido em ~650 sites (Maigret), com relatório', action: { route: '/osint/usuario' } },
  { id: 'osint-telefone', cat: 'digital', icon: 'smartphone', title: 'Telefone e ofício à operadora', sub: 'DDD, região, pesquisas e requisição de dados cadastrais', action: { route: '/osint/telefone' } },
  { id: 'osint', cat: 'digital', icon: 'user-search', title: 'OSINT — fontes abertas', sub: 'Pesquisa rápida e 129 fontes por categoria', action: { route: '/osint' } },
  // Plantão
  { id: 'checklists', cat: 'plantao', icon: 'list-checks', title: 'Checklists de ocorrência', sub: 'Passo a passo por tipo de ocorrência', action: { route: '/checklists' } },
  { id: 'historico', cat: 'plantao', icon: 'history', title: 'Histórico', sub: 'Checklists salvos na sua conta', action: { route: '/historico' } },
  { id: 'orientacoes', cat: 'plantao', icon: 'book-open', title: 'Orientações gerais', sub: 'Procedimentos e regras do plantão', action: { route: '/ref/orientacoes' } },
  { id: 'requisicoes', cat: 'plantao', icon: 'table-2', title: 'Tabela IC / IML', sub: 'Natureza e objetivo das requisições periciais', action: { route: '/ref/requisicoes' } },

  // Documentos oficiais
  { id: 'doc-sangue', cat: 'documentos', icon: 'droplet', title: 'Coleta de sangue', sub: 'Autorização — Resolução CONTRAN 432/2013', action: { doc: 'autorizacaoSangue' } },
  { id: 'doc-celular', cat: 'documentos', icon: 'smartphone', title: 'Extração de celular', sub: 'Autorização de acesso a dados do aparelho', action: { doc: 'autorizacaoCelular' } },
  { id: 'doc-entrada', cat: 'documentos', icon: 'door-open', title: 'Entrada em residência', sub: 'Consentimento — art. 5º, XI, CF', action: { doc: 'autorizacaoEntrada' } },
  { id: 'doc-fonar', cat: 'documentos', icon: 'shield-alert', title: 'FONAR', sub: 'Formulário Nacional de Avaliação de Risco', action: { doc: 'fonar' } },
  { id: 'doc-mpu', cat: 'documentos', icon: 'shield-check', title: 'Termo de pedido de MPU', sub: 'Questionário e medidas protetivas requeridas', action: { doc: 'termoMPU' } },
  { id: 'doc-liberacao', cat: 'documentos', icon: 'file-check', title: 'Liberação de corpo necropsiado', sub: 'Termo de declarações + autorização (DGP-10 e 13/93)', action: { doc: 'liberacaoCorpo' } },
  { id: 'doc-troca', cat: 'documentos', icon: 'arrow-left-right', title: 'Troca de plantão', sub: 'Autorização para alteração de escala', action: { doc: 'alteracaoPlantao' } },
  { id: 'doc-certidao', cat: 'documentos', icon: 'stamp', title: 'Certidão', sub: 'Recusas, medida protetiva e texto livre', action: { doc: 'certidao' } },

  // Modelos de texto
  { id: 'tpl-captura', cat: 'modelos', icon: 'user-search', title: 'Captura de procurado', sub: 'Histórico do BO de captura', action: { template: 'historicoCaptura' } },
  { id: 'tpl-contato', cat: 'modelos', icon: 'phone', title: 'Autorização de contato', sub: 'WhatsApp e e-mail para movimentações', action: { template: 'autorizacaoContato' } },
  { id: 'tpl-fotos', cat: 'modelos', icon: 'camera', title: 'Fotografias de lesões', sub: 'Autorização e anexo ao procedimento', action: { template: 'autorizacaoFotografias' } },
  { id: 'tpl-representacao', cat: 'modelos', icon: 'gavel', title: 'Representação criminal', sub: 'Manifestação da vítima — art. 38 CPP', action: { template: 'representacaoCriminal' } },
  { id: 'tpl-protetiva', cat: 'modelos', icon: 'shield', title: 'Medida protetiva', sub: 'Lei Maria da Penha — arts. 22 a 24', action: { template: 'medidaProtetiva' } },
  { id: 'tpl-tco', cat: 'modelos', icon: 'file-text', title: 'Lavratura de TCO', sub: 'Termo circunstanciado — Lei 9.099/95', action: { template: 'lavraturaTermoCircunstanciado' } },
  { id: 'tpl-vida', cat: 'modelos', icon: 'user', title: 'Vida pregressa', sub: 'Peça conjunta ou separada — art. 6º, IX, CPP', action: { template: 'vidaPregressa' } },
  { id: 'tpl-constatacao', cat: 'modelos', icon: 'flask-conical', title: 'Auto de constatação preliminar', sub: 'Quesitos aos peritos — substância entorpecente', action: { template: 'autoConstatacao' } },
  { id: 'tpl-deliberacao', cat: 'modelos', icon: 'scroll-text', title: 'Deliberação da AP', sub: 'Determinações da autoridade policial', action: { template: 'deliberacaoAP' } },
  { id: 'tpl-desaparecimento', cat: 'modelos', icon: 'user-round-search', title: 'Desaparecimento de pessoa', sub: 'Histórico do BO de desaparecimento', action: { template: 'historicoDesaparecimento' } },

  // Consulta e ferramentas
  { id: 'processos', cat: 'ferramentas', icon: 'bell', title: 'Processos monitorados', sub: 'Movimentações e intimações no Telegram, com resumo automático', action: { route: '/processos' } },
  { id: 'emails', cat: 'ferramentas', icon: 'mail', title: 'Modelos de e-mail', sub: 'Comunicações institucionais prontas', action: { route: '/emails' } },
  { id: 'quesitos', cat: 'ferramentas', icon: 'microscope', title: 'Quesitos periciais', sub: 'Manual da PCSP por tipo de crime', action: { route: '/quesitos' } },
  { id: 'legislacao', cat: 'ferramentas', icon: 'scale', title: 'Legislação', sub: 'CP, CPP e leis especiais mais usadas', action: { route: '/legislacao' } },
  { id: 'bopm', cat: 'ferramentas', icon: 'list-ordered', title: 'Códigos de ocorrência', sub: 'Tabela de naturezas do BOPM / R.O.', action: { route: '/bopm' } },
  { id: 'pre-atendimento', cat: 'ferramentas', icon: 'clipboard-pen', title: 'Pré-atendimento', sub: 'Ficha para quem se apresenta espontaneamente', action: { href: 'pre-atendimento.html' } },
  { id: 'links', cat: 'ferramentas', icon: 'link', title: 'Links úteis', sub: 'Sistemas e portais usados no plantão', action: { route: '/links' } },
];

// internal: true → só abre na rede interna da PCSP
const LINKS = [
  { name: 'BNMP', desc: 'Banco Nacional de Mandados de Prisão — CNJ', href: 'https://portalbnmp.cnj.jus.br/' },
  { name: 'Consulta Advogados', desc: 'Cadastro Nacional de Advogados — OAB', href: 'https://cna.oab.org.br/' },
  { name: 'Córtex', desc: 'Plataforma integrada de segurança pública — MJ', href: 'https://cortex.mj.gov.br/index.php' },
  { name: 'Diário Oficial', desc: 'Diário Oficial do Estado de São Paulo', href: 'https://www.imprensaoficial.com.br/' },
  { name: 'Gepol', desc: 'Portal de gestão policial', href: 'https://www.gepol.com.br/portal.php' },
  { name: 'Infoseg', desc: 'Sistema Nacional de Informações de Segurança — SINESP', href: 'https://seguranca.sinesp.gov.br/sinesp-seguranca/login.jsf' },
  { name: 'Intranet PCSP', desc: 'Intranet da Polícia Civil do Estado de São Paulo', href: 'http://10.75.200.2/', internal: true },
  { name: 'LEAD', desc: 'Sistema LEAD — PC-SP', href: 'http://lead.policiacivil.sp.gov.br/', internal: true },
  { name: 'Mapa Copom', desc: 'Mapa operacional Copom', href: 'https://goo.gl/maps/ucfCNb9YV8JgTWoz6' },
  { name: 'Mapa Decap', desc: 'Mapa das delegacias — Decap', href: 'https://www.google.com/maps/d/u/0/viewer?mid=1Cn5198YTPrwcJEoVW4B1RIkr1Sc&shorturl=1' },
  { name: 'Mapa Estadual', desc: 'Mapa estadual das unidades PC-SP', href: 'https://www.google.com/maps/d/edit?mid=1BE_YvZ3biN6F4-m5WGgnVMqlYCtgCEM&usp=sharing' },
  { name: 'Minha Área SP', desc: 'Portal de serviços do servidor público paulista', href: 'https://minhaarea.sp.gov.br/plataformasp' },
  { name: 'Muralha Paulista', desc: 'Sistema operacional de monitoramento — SP', href: 'https://operacional.muralhapaulista.sp.gov.br/' },
  { name: 'Prodesp', desc: 'Terminal Prodesp', href: 'http://10.200.82.36/emulador', internal: true },
  { name: 'SAEP Perícias', desc: 'Sistema de Apoio às Estatísticas Periciais — Polícia Científica', href: 'https://saepweb.policiacientifica.sp.gov.br/saep/' },
  { name: 'Segunda Via de Laudos', desc: 'Solicitação de segunda via de laudos', href: 'http://10.78.1.6/SegundaViaDeLaudos', internal: true },
  { name: 'SOU.SP', desc: 'Sistema do servidor público estadual de São Paulo', href: 'https://servidor.sou.sp.gov.br/esc' },
  { name: 'TJ-SP', desc: 'Portal de serviços do Tribunal de Justiça de São Paulo', href: 'https://esaj.tjsp.jus.br/esaj?servico=190090' },
  { name: 'Unidades PC-SP', desc: 'Consulta de unidades da Polícia Civil de SP', href: 'https://dipol.policiacivil.sp.gov.br/sup-unidades/' },
];

// Ícone (Lucide) para cada tipo de checklist
const OCC_ICONS = {
  captura: 'user-search',
  flagrante_captura: 'siren',
  flagrante_geral: 'siren',
  adulteracao_veiculo: 'search',
  homicidio: 'triangle-alert',
  adolescente: 'user',
  violencia_domestica: 'shield-alert',
  trafico: 'microscope',
  dano: 'triangle-alert',
  embriaguez: 'droplet',
  cadaver: 'file-text',
  arma_fogo: 'shield',
  morte_suspeita: 'search',
  morte_natural: 'file-text',
};
function occIcon(occ) { return OCC_ICONS[occ.id] || 'clipboard-list'; }
