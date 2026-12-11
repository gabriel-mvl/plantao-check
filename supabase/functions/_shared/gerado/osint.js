// ARQUIVO GERADO por scripts/sincronizar-bot.mjs a partir de js/osint.js. Não edite aqui.
// deno-lint-ignore-file
/* ============================================================
   PLANTÃO CHECK — OSINT (fontes abertas para investigação)
   OSINT_CATEGORIAS: links organizados por categoria.
   OSINT_BUSCAS: modelos de busca para a "Pesquisa rápida"
     ({q} = termo digitado; q = texto da busca no buscador).
   Marcadores: login (exige conta), pago, captcha, rede (só na rede
   interna), app (aplicativo de celular).
   A Pesquisa rápida foi inspirada no QueryTool, de ORYON
   (https://github.com/osintshifu/querytool). Nenhum código ou
   catálogo daquele projeto foi copiado.
   ============================================================ */

const OSINT_CATEGORIAS = [
  {
    id: 'buscadores', nome: 'Buscadores e operadores', icone: 'search',
    links: [
      { n: 'Google', d: 'Use aspas para frase exata, site:, filetype:, intitle:, inurl: e -palavra', u: 'https://www.google.com/' },
      { n: 'Google — busca avançada', d: 'Formulário com todos os filtros (idioma, região, data, tipo de arquivo)', u: 'https://www.google.com/advanced_search' },
      { n: 'Google Notícias', d: 'Notícias por termo, com filtro de data', u: 'https://news.google.com/?hl=pt-BR&gl=BR&ceid=BR:pt-419' },
      { n: 'Bing', d: 'Índice diferente do Google; aceita os mesmos operadores', u: 'https://www.bing.com/' },
      { n: 'Yandex', d: 'Bom para nomes, perfis e busca reversa de imagem', u: 'https://yandex.com/' },
      { n: 'DuckDuckGo', d: 'Busca sem personalização por histórico', u: 'https://duckduckgo.com/' },
      { n: 'Startpage', d: 'Resultados do Google sem rastreamento', u: 'https://www.startpage.com/' },
      { n: 'Mojeek', d: 'Índice próprio, independente do Google e do Bing', u: 'https://www.mojeek.com/' },
      { n: 'Google Dorks — guia (Exploit-DB)', d: 'Base de operadores avançados por tema', u: 'https://www.exploit-db.com/google-hacking-database' },
    ],
  },
  {
    id: 'redes', nome: 'Redes sociais e mensageiros', icone: 'user-search',
    links: [
      { n: 'X (Twitter) — busca avançada', d: 'Filtros por conta, período, palavras e localização', u: 'https://x.com/search-advanced', t: ['login'] },
      { n: 'Facebook', d: 'Busca de pessoas, páginas, grupos e publicações', u: 'https://www.facebook.com/search/top', t: ['login'] },
      { n: 'Instagram', d: 'Perfis, hashtags e locais', u: 'https://www.instagram.com/', t: ['login'] },
      { n: 'TikTok', d: 'Vídeos, perfis e hashtags', u: 'https://www.tiktok.com/explore' },
      { n: 'Kwai', d: 'Vídeos curtos, muito usado no Brasil', u: 'https://www.kwai.com/' },
      { n: 'YouTube', d: 'Vídeos; use os filtros de data de envio', u: 'https://www.youtube.com/' },
      { n: 'LinkedIn', d: 'Perfis profissionais e empresas', u: 'https://www.linkedin.com/search/results/all/', t: ['login'] },
      { n: 'Reddit', d: 'Fóruns e comunidades', u: 'https://www.reddit.com/search/' },
      { n: 'Threads', d: 'Rede da Meta ligada ao Instagram', u: 'https://www.threads.net/', t: ['login'] },
      { n: 'Bluesky', d: 'Busca de publicações e perfis', u: 'https://bsky.app/search' },
      { n: 'TGStat', d: 'Busca e estatísticas de canais e grupos do Telegram', u: 'https://tgstat.com/' },
      { n: 'Telemetr', d: 'Busca de canais do Telegram e menções', u: 'https://telemetr.io/' },
      { n: 'Social Searcher', d: 'Busca simultânea em várias redes', u: 'https://www.social-searcher.com/' },
    ],
  },
  {
    id: 'identificadores', nome: 'Usuário, e-mail e telefone', icone: 'user',
    links: [
      { n: 'WhatsMyName', d: 'Procura um nome de usuário em centenas de sites', u: 'https://whatsmyname.app/' },
      { n: 'Namechk', d: 'Disponibilidade de nome de usuário em redes e domínios', u: 'https://namechk.com/' },
      { n: 'Epieos', d: 'Contas vinculadas a um e-mail ou telefone (Google, outros serviços)', u: 'https://epieos.com/' },
      { n: 'Have I Been Pwned', d: 'Se um e-mail apareceu em vazamentos conhecidos', u: 'https://haveibeenpwned.com/' },
      { n: 'Hunter — verificador de e-mail', d: 'Se um endereço de e-mail existe', u: 'https://hunter.io/email-verifier', t: ['login'] },
      { n: 'ABR Telecom — consulta de operadora', d: 'Operadora atual de um número (considera portabilidade)', u: 'https://consultanumero.abrtelecom.com.br/consultanumero/consulta/consultaSituacaoAtualCtg', t: ['captcha'] },
      { n: 'Truecaller', d: 'Nome associado a um número, informado por usuários', u: 'https://www.truecaller.com/', t: ['login'] },
      { n: 'WhatsApp — abrir conversa', d: 'wa.me/55DDDNÚMERO mostra se o número tem WhatsApp (foto e recado, se públicos)', u: 'https://wa.me/' },
    ],
  },
  {
    id: 'imagens', nome: 'Imagens, vídeos e metadados', icone: 'camera',
    links: [
      { n: 'Google Lens', d: 'Busca reversa de imagem e de objetos na foto', u: 'https://lens.google.com/' },
      { n: 'Yandex Imagens', d: 'Busca reversa forte para rostos e lugares', u: 'https://yandex.com/images/' },
      { n: 'Bing — busca visual', d: 'Busca reversa de imagem', u: 'https://www.bing.com/visualsearch' },
      { n: 'TinEye', d: 'Onde e desde quando uma imagem circula', u: 'https://tineye.com/' },
      { n: 'FotoForensics', d: 'Análise de manipulação (ELA) e metadados', u: 'https://fotoforensics.com/' },
      { n: 'Forensically', d: 'Clonagem, ruído e ELA, direto no navegador', u: 'https://29a.ch/photo-forensics/' },
      { n: 'Jimpl', d: 'Lê EXIF: data, câmera e GPS da foto', u: 'https://jimpl.com/' },
      { n: 'InVID-WeVerify', d: 'Extensão para verificar vídeos: quadros-chave, busca reversa, metadados', u: 'https://weverify.eu/verification-plugin/' },
      { n: 'Wayback Machine — salvar página', d: 'Gera cópia arquivada e datada de uma página (preservação)', u: 'https://web.archive.org/save' },
    ],
  },
  {
    id: 'geo', nome: 'Geolocalização e mapas', icone: 'map-pin',
    links: [
      { n: 'Google Maps', d: 'Mapa, satélite e Street View', u: 'https://www.google.com/maps' },
      { n: 'Google Earth', d: 'Imagens de satélite em 3D e imagens históricas (versão para computador)', u: 'https://earth.google.com/web/' },
      { n: 'Mapillary', d: 'Fotos de rua enviadas por usuários, inclusive onde não há Street View', u: 'https://www.mapillary.com/app/' },
      { n: 'OpenStreetMap', d: 'Mapa colaborativo detalhado', u: 'https://www.openstreetmap.org/' },
      { n: 'Overpass Turbo', d: 'Encontra elementos no mapa (ex.: todas as farmácias perto de um ponto)', u: 'https://overpass-turbo.eu/' },
      { n: 'SunCalc', d: 'Posição do sol e sombras por data e hora, para datar fotos', u: 'https://www.suncalc.org/' },
      { n: 'Wikimapia', d: 'Mapa com marcações de locais feitas por usuários', u: 'https://wikimapia.org/' },
      { n: 'Copernicus Browser', d: 'Imagens de satélite Sentinel recentes e históricas', u: 'https://browser.dataspace.copernicus.eu/' },
      { n: 'GeoSampa', d: 'Mapa da cidade de São Paulo: lotes, zoneamento, equipamentos', u: 'https://geosampa.prefeitura.sp.gov.br/' },
      { n: 'Busca CEP — Correios', d: 'Endereço por CEP e CEP por endereço', u: 'https://buscacepinter.correios.com.br/app/endereco/index.php' },
      { n: 'IBGE Cidades', d: 'Dados de municípios', u: 'https://cidades.ibge.gov.br/' },
    ],
  },
  {
    id: 'empresas', nome: 'Empresas e CNPJ', icone: 'building-2',
    links: [
      { n: 'Receita Federal — comprovante de CNPJ', d: 'Situação cadastral, sócios (QSA) e endereço', u: 'https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/Cnpjreva_Solicitacao.asp', t: ['captcha'] },
      { n: 'Casa dos Dados', d: 'Busca de empresas por nome, sócio, endereço e atividade', u: 'https://casadosdados.com.br/' },
      { n: 'CNPJ.biz', d: 'Dados públicos de CNPJ e empresas do mesmo sócio', u: 'https://cnpj.biz/' },
      { n: 'Simples Nacional — consulta optante', d: 'Se a empresa é optante do Simples ou MEI', u: 'https://consopt.www8.receita.fazenda.gov.br/consultaoptantes', t: ['captcha'] },
      { n: 'JUCESP Online', d: 'Ficha cadastral e atos de empresas paulistas', u: 'https://www.jucesponline.sp.gov.br/' },
      { n: 'Sintegra', d: 'Inscrição estadual por estado', u: 'http://www.sintegra.gov.br/' },
      { n: 'INPI — marcas e patentes', d: 'Titulares de marcas e patentes', u: 'https://busca.inpi.gov.br/pePI/' },
      { n: 'OpenCorporates', d: 'Empresas de vários países', u: 'https://opencorporates.com/' },
      { n: 'Portal da Transparência — sanções (CEIS/CNEP)', d: 'Empresas e pessoas punidas pela administração pública', u: 'https://portaldatransparencia.gov.br/sancoes' },
    ],
  },
  {
    id: 'justica', nome: 'Justiça, processos e diários oficiais', icone: 'gavel',
    links: [
      { n: 'BNMP — mandados de prisão', d: 'Consulta pública de mandados (cadastro prévio; consulta individual)', u: 'https://portalbnmp.cnj.jus.br/' },
      { n: 'DJEN — comunicações processuais', d: 'Intimações e editais publicados por todos os tribunais', u: 'https://comunica.pje.jus.br/' },
      { n: 'JusBrasil', d: 'Processos, diários oficiais e jurisprudência por nome', u: 'https://www.jusbrasil.com.br/' },
      { n: 'Escavador', d: 'Processos e diários oficiais por nome', u: 'https://www.escavador.com/' },
      { n: 'TJSP — 1º grau (e-SAJ)', d: 'Consulta processual por nome, documento ou número', u: 'https://esaj.tjsp.jus.br/cpopg/open.do' },
      { n: 'TJSP — 2º grau (e-SAJ)', d: 'Recursos e processos de competência originária', u: 'https://esaj.tjsp.jus.br/cposg/open.do' },
      { n: 'TJSP — Diário da Justiça (DJE)', d: 'Publicações do TJSP por data e caderno', u: 'https://dje.tjsp.jus.br/cdje/index.do' },
      { n: 'TRF3 — PJe consulta pública', d: 'Justiça Federal em SP e MS', u: 'https://pje1g.trf3.jus.br/pje/ConsultaPublica/listView.seam' },
      { n: 'STJ — consulta processual', d: 'Processos no Superior Tribunal de Justiça', u: 'https://processo.stj.jus.br/processo/pesquisa/' },
      { n: 'STF — portal', d: 'Processos e jurisprudência do Supremo', u: 'https://portal.stf.jus.br/' },
      { n: 'Diário Oficial da União', d: 'Nomeações, contratos, editais', u: 'https://www.in.gov.br/servicos/diario-oficial-da-uniao' },
      { n: 'Diário Oficial do Estado de SP', d: 'Atos do governo paulista', u: 'https://www.doe.sp.gov.br/' },
      { n: 'Querido Diário', d: 'Busca em diários oficiais de centenas de municípios', u: 'https://queridodiario.ok.org.br/' },
      { n: 'CNA — Cadastro Nacional de Advogados', d: 'Inscrição e situação na OAB', u: 'https://cna.oab.org.br/' },
    ],
  },
  {
    id: 'governo', nome: 'Governo, transparência e eleições', icone: 'scale',
    links: [
      { n: 'Portal da Transparência', d: 'Servidores federais, benefícios sociais, viagens, cartões, contratos', u: 'https://portaldatransparencia.gov.br/' },
      { n: 'Portal da Transparência — pessoa física', d: 'Vínculos de uma pessoa com o governo federal (servidor, benefícios)', u: 'https://portaldatransparencia.gov.br/pessoa-fisica/busca/lista' },
      { n: 'Transparência SP', d: 'Servidores e despesas do Estado de São Paulo', u: 'https://www.transparencia.sp.gov.br/' },
      { n: 'DivulgaCandContas (TSE)', d: 'Candidatos: bens declarados, doadores, prestação de contas', u: 'https://divulgacandcontas.tse.jus.br/' },
      { n: 'TSE — filiação partidária', d: 'Consulta de filiados a partidos', u: 'https://filia-consulta.tse.jus.br/' },
      { n: 'Receita — situação do CPF', d: 'Confirma nome e situação de um CPF (exige data de nascimento)', u: 'https://servicos.receita.fazenda.gov.br/servicos/cpf/consultasituacao/consultapublica.asp', t: ['captcha'] },
      { n: 'CFM — busca de médicos', d: 'Registro e situação de médicos', u: 'https://portal.cfm.org.br/busca-medicos/' },
      { n: 'CNES — estabelecimentos e profissionais de saúde', d: 'Onde um profissional de saúde atua', u: 'https://cnes.datasus.gov.br/' },
      { n: 'Falecidos no Brasil', d: 'Registros de óbito informados por cartórios', u: 'https://www.falecidosnobrasil.org.br/' },
      { n: 'Base dos Dados', d: 'Bases públicas tratadas (CNPJ, eleições, servidores…)', u: 'https://basedosdados.org/' },
      { n: 'dados.gov.br', d: 'Portal de dados abertos do governo federal', u: 'https://dados.gov.br/' },
    ],
  },
  {
    id: 'veiculos', nome: 'Veículos, aeronaves e embarcações', icone: 'map-pin',
    links: [
      { n: 'Sinesp Cidadão', d: 'Situação de veículo pela placa (roubo/furto) — aplicativo', u: 'https://www.gov.br/pt-br/apps/sinesp-cidadao', t: ['app'] },
      { n: 'DETRAN-SP', d: 'Débitos, restrições e serviços de veículos', u: 'https://www.detran.sp.gov.br/' },
      { n: 'Tabela FIPE', d: 'Preço médio de veículos por modelo e ano', u: 'https://veiculos.fipe.org.br/' },
      { n: 'ANTT — RNTRC', d: 'Transportadores rodoviários de carga cadastrados', u: 'https://consultapublica.antt.gov.br/Site/ConsultaRNTRC.aspx' },
      { n: 'ANAC — Registro Aeronáutico Brasileiro', d: 'Proprietário e operador de aeronave pela matrícula', u: 'https://sistemas.anac.gov.br/aeronaves/cons_rab.asp' },
      { n: 'Flightradar24', d: 'Voos em tempo real e histórico recente', u: 'https://www.flightradar24.com/' },
      { n: 'ADS-B Exchange', d: 'Rastreio de aeronaves sem filtragem', u: 'https://globe.adsbexchange.com/' },
      { n: 'MarineTraffic', d: 'Posição e histórico de embarcações', u: 'https://www.marinetraffic.com/' },
      { n: 'VesselFinder', d: 'Posição de navios em tempo real', u: 'https://www.vesselfinder.com/' },
    ],
  },
  {
    id: 'web', nome: 'Domínios, IPs e sites', icone: 'link',
    links: [
      { n: 'Registro.br — WHOIS', d: 'Titular, documento e contatos de domínios .br', u: 'https://registro.br/tecnologia/ferramentas/whois/' },
      { n: 'who.is', d: 'WHOIS de domínios internacionais', u: 'https://who.is/' },
      { n: 'ViewDNS.info', d: 'WHOIS reverso, histórico de IP, domínios no mesmo IP', u: 'https://viewdns.info/' },
      { n: 'DNSDumpster', d: 'Mapa de DNS e subdomínios', u: 'https://dnsdumpster.com/' },
      { n: 'crt.sh', d: 'Certificados emitidos para um domínio (revela subdomínios)', u: 'https://crt.sh/' },
      { n: 'SecurityTrails', d: 'Histórico de DNS e WHOIS', u: 'https://securitytrails.com/', t: ['login'] },
      { n: 'urlscan.io', d: 'Analisa uma página com segurança: capturas, servidores, redirecionamentos', u: 'https://urlscan.io/' },
      { n: 'VirusTotal', d: 'Reputação de URL, domínio, IP e arquivo', u: 'https://www.virustotal.com/' },
      { n: 'BuiltWith', d: 'Tecnologias e códigos de rastreamento de um site (liga sites do mesmo dono)', u: 'https://builtwith.com/' },
      { n: 'Shodan', d: 'Dispositivos e serviços expostos na internet', u: 'https://www.shodan.io/', t: ['login'] },
      { n: 'Censys', d: 'Hosts e certificados expostos', u: 'https://search.censys.io/' },
      { n: 'ipinfo.io', d: 'Provedor, localização aproximada e tipo de um IP', u: 'https://ipinfo.io/' },
      { n: 'AbuseIPDB', d: 'Denúncias de abuso ligadas a um IP', u: 'https://www.abuseipdb.com/' },
      { n: 'Wayback Machine', d: 'Versões antigas de sites', u: 'https://web.archive.org/' },
      { n: 'archive.today', d: 'Cópias arquivadas de páginas e redes sociais', u: 'https://archive.ph/' },
    ],
  },
  {
    id: 'cripto', nome: 'Criptomoedas', icone: 'key-round',
    links: [
      { n: 'Blockchair', d: 'Explorador de várias blockchains (BTC, ETH, LTC…)', u: 'https://blockchair.com/' },
      { n: 'mempool.space', d: 'Explorador de Bitcoin', u: 'https://mempool.space/' },
      { n: 'Blockchain.com Explorer', d: 'Bitcoin e Ethereum', u: 'https://www.blockchain.com/explorer' },
      { n: 'WalletExplorer', d: 'Agrupa endereços Bitcoin e identifica corretoras', u: 'https://www.walletexplorer.com/' },
      { n: 'Etherscan', d: 'Ethereum e tokens ERC-20', u: 'https://etherscan.io/' },
      { n: 'Tronscan', d: 'Rede TRON — onde circula muito USDT usado em golpes', u: 'https://tronscan.org/' },
      { n: 'BscScan', d: 'BNB Smart Chain', u: 'https://bscscan.com/' },
      { n: 'Chainabuse', d: 'Denúncias de golpes ligadas a carteiras', u: 'https://www.chainabuse.com/' },
    ],
  },
  {
    id: 'vazamentos', nome: 'Vazamentos e ameaças', icone: 'shield-alert',
    links: [
      { n: 'Have I Been Pwned', d: 'Vazamentos que incluem um e-mail ou domínio', u: 'https://haveibeenpwned.com/' },
      { n: 'Intelligence X', d: 'Busca em vazamentos, darknet e arquivos (gratuito limitado)', u: 'https://intelx.io/', t: ['login'] },
      { n: 'Hudson Rock — infostealers', d: 'Se um e-mail ou domínio aparece em computadores infectados', u: 'https://www.hudsonrock.com/threat-intelligence-cybercrime-tools' },
      { n: 'AlienVault OTX', d: 'Indicadores de ameaça ligados a IP, domínio ou arquivo', u: 'https://otx.alienvault.com/' },
    ],
  },
  {
    id: 'procurados', nome: 'Procurados e desaparecidos', icone: 'siren',
    links: [
      { n: 'Interpol — difusões vermelhas', d: 'Procurados internacionais', u: 'https://www.interpol.int/How-we-work/Notices/Red-Notices/View-Red-Notices' },
      { n: 'Interpol — difusões amarelas', d: 'Pessoas desaparecidas', u: 'https://www.interpol.int/How-we-work/Notices/Yellow-Notices/View-Yellow-Notices' },
      { n: 'FBI — Most Wanted', d: 'Procurados pelo FBI', u: 'https://www.fbi.gov/wanted' },
      { n: 'Disque Denúncia — procurados', d: 'Procurados divulgados pelo Disque Denúncia (RJ)', u: 'https://www.disquedenuncia.org.br/' },
    ],
  },
  {
    id: 'guias', nome: 'Guias e coleções de ferramentas', icone: 'book-open',
    links: [
      { n: 'OSINT Framework', d: 'Árvore de ferramentas por tipo de dado', u: 'https://osintframework.com/' },
      { n: 'Bellingcat — Online Investigations Toolkit', d: 'Ferramentas comentadas por investigadores', u: 'https://bellingcat.gitbook.io/toolkit' },
      { n: 'OSINT Brazuca', d: 'Fontes abertas brasileiras reunidas pela comunidade', u: 'https://github.com/osintbrazuca/osint-brazuca' },
      { n: 'Awesome OSINT', d: 'Lista extensa de ferramentas, por categoria', u: 'https://github.com/jivoi/awesome-osint' },
      { n: 'QueryTool (ORYON)', d: 'Montador de buscas com 178 fontes internacionais, em um único arquivo HTML. Inspirou a Pesquisa rápida', u: 'https://github.com/osintshifu/querytool' },
    ],
  },
];

// Pesquisa rápida: tipo de dado → fontes que aceitam o termo direto no link.
// Cada fonte: n (nome), u (endereço com {q}) ou g (consulta do Google com {q}).
const OSINT_BUSCAS = {
  nome: {
    rotulo: 'Nome ou termo', exemplo: 'Ex.: João da Silva Souza',
    fontes: [
      { n: 'Google — frase exata', g: '"{q}"' },
      { n: 'Google — sites .gov.br', g: '"{q}" site:gov.br' },
      { n: 'Google — diários oficiais', g: '"{q}" (site:in.gov.br OR site:doe.sp.gov.br OR site:imprensaoficial.com.br OR site:jusbrasil.com.br/diarios)' },
      { n: 'Google — documentos', g: '"{q}" (filetype:pdf OR filetype:doc OR filetype:docx OR filetype:xls OR filetype:xlsx)' },
      { n: 'Google — redes sociais', g: '"{q}" (site:instagram.com OR site:facebook.com OR site:tiktok.com OR site:x.com OR site:linkedin.com OR site:youtube.com)' },
      { n: 'Google Notícias', u: 'https://news.google.com/search?q=%22{q}%22&hl=pt-BR&gl=BR&ceid=BR:pt-419' },
      { n: 'Bing — frase exata', u: 'https://www.bing.com/search?q=%22{q}%22' },
      { n: 'Yandex', u: 'https://yandex.com/search/?text=%22{q}%22' },
      { n: 'JusBrasil', u: 'https://www.jusbrasil.com.br/busca?q={q}' },
      { n: 'Escavador', u: 'https://www.escavador.com/busca?q={q}' },
      { n: 'Querido Diário', u: 'https://queridodiario.ok.org.br/pesquisa?termo={q}' },
      { n: 'Portal da Transparência', u: 'https://portaldatransparencia.gov.br/busca?termo={q}' },
      { n: 'Casa dos Dados (empresas)', u: 'https://casadosdados.com.br/solucao/cnpj/pesquisa-avancada?q={q}' },
      { n: 'YouTube', u: 'https://www.youtube.com/results?search_query=%22{q}%22' },
      { n: 'TikTok', u: 'https://www.tiktok.com/search?q={q}' },
      { n: 'X (Twitter)', u: 'https://x.com/search?q=%22{q}%22&f=live' },
      { n: 'Facebook', u: 'https://www.facebook.com/search/top?q={q}' },
    ],
  },
  usuario: {
    rotulo: 'Nome de usuário', exemplo: 'Ex.: joaosilva123 (sem @)',
    limpar: (v) => v.replace(/^@/, '').trim(),
    fontes: [
      { n: 'WhatsMyName (centenas de sites)', u: 'https://whatsmyname.app/?q={q}' },
      { n: 'Instagram', u: 'https://www.instagram.com/{q}/' },
      { n: 'TikTok', u: 'https://www.tiktok.com/@{q}' },
      { n: 'X (Twitter)', u: 'https://x.com/{q}' },
      { n: 'Facebook', u: 'https://www.facebook.com/{q}' },
      { n: 'YouTube', u: 'https://www.youtube.com/@{q}' },
      { n: 'Telegram', u: 'https://t.me/{q}' },
      { n: 'Threads', u: 'https://www.threads.net/@{q}' },
      { n: 'Kwai', u: 'https://www.kwai.com/@{q}' },
      { n: 'GitHub', u: 'https://github.com/{q}' },
      { n: 'Reddit', u: 'https://www.reddit.com/user/{q}' },
      { n: 'Google — menções', g: '"{q}"' },
    ],
  },
  email: {
    rotulo: 'E-mail', exemplo: 'Ex.: nome@provedor.com',
    fontes: [
      { n: 'Google — menções', g: '"{q}"' },
      { n: 'Have I Been Pwned', u: 'https://haveibeenpwned.com/account/{q}' },
      { n: 'Epieos', u: 'https://epieos.com/?q={q}&t=email' },
      { n: 'Hunter — verificador', u: 'https://hunter.io/email-verifier/{q}' },
      { n: 'Intelligence X', u: 'https://intelx.io/?s={q}' },
    ],
  },
  telefone: {
    rotulo: 'Telefone', exemplo: 'Ex.: (11) 91234-5678',
    limpar: (v) => v.replace(/\D/g, ''),
    fontes: [
      { n: 'Google — formatos comuns', gfn: (d) => {
        const l = d.replace(/^55/, '');
        const ddd = l.slice(0, 2), num = l.slice(2);
        const meio = num.length === 9 ? `${num.slice(0, 5)}-${num.slice(5)}` : `${num.slice(0, 4)}-${num.slice(4)}`;
        return `"${l}" OR "${ddd} ${meio}" OR "(${ddd}) ${meio}" OR "${num}"`;
      } },
      { n: 'WhatsApp (abrir conversa)', fn: (d) => `https://wa.me/${d.startsWith('55') ? d : '55' + d}` },
      { n: 'Truecaller', u: 'https://www.truecaller.com/search/br/{q}' },
      { n: 'Epieos', u: 'https://epieos.com/?q=%2B{q55}&t=phone' },
    ],
  },
  cnpj: {
    rotulo: 'CNPJ', exemplo: 'Ex.: 00.000.000/0001-00',
    limpar: (v) => v.replace(/\D/g, ''),
    fontes: [
      { n: 'CNPJ.biz', u: 'https://cnpj.biz/{q}' },
      { n: 'BrasilAPI (dados da Receita, JSON)', u: 'https://brasilapi.com.br/api/cnpj/v1/{q}' },
      { n: 'Google — menções', gfn: (d) => `"${d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')}" OR "${d}"` },
      { n: 'JusBrasil', u: 'https://www.jusbrasil.com.br/busca?q={q}' },
    ],
  },
  dominio: {
    rotulo: 'Domínio ou site', exemplo: 'Ex.: exemplo.com.br',
    limpar: (v) => v.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase(),
    fontes: [
      { n: 'Registro.br (domínios .br)', u: 'https://registro.br/tecnologia/ferramentas/whois/?search={q}' },
      { n: 'who.is', u: 'https://who.is/whois/{q}' },
      { n: 'crt.sh (certificados)', u: 'https://crt.sh/?q={q}' },
      { n: 'urlscan.io', u: 'https://urlscan.io/domain/{q}' },
      { n: 'VirusTotal', u: 'https://www.virustotal.com/gui/domain/{q}' },
      { n: 'BuiltWith', u: 'https://builtwith.com/{q}' },
      { n: 'ViewDNS — IP history', u: 'https://viewdns.info/iphistory/?domain={q}' },
      { n: 'Wayback Machine', u: 'https://web.archive.org/web/*/{q}*' },
      { n: 'Google — páginas indexadas', g: 'site:{q}' },
      { n: 'Google — menções externas', g: '"{q}" -site:{q}' },
    ],
  },
  ip: {
    rotulo: 'Endereço IP', exemplo: 'Ex.: 200.100.50.25',
    limpar: (v) => v.trim(),
    fontes: [
      { n: 'ipinfo.io', u: 'https://ipinfo.io/{q}' },
      { n: 'Registro.br (IPs brasileiros)', u: 'https://registro.br/tecnologia/ferramentas/whois/?search={q}' },
      { n: 'AbuseIPDB', u: 'https://www.abuseipdb.com/check/{q}' },
      { n: 'VirusTotal', u: 'https://www.virustotal.com/gui/ip-address/{q}' },
      { n: 'Shodan', u: 'https://www.shodan.io/host/{q}' },
      { n: 'Censys', u: 'https://search.censys.io/hosts/{q}' },
      { n: 'ViewDNS — domínios no mesmo IP', u: 'https://viewdns.info/reverseip/?host={q}&t=1' },
    ],
  },
  cripto: {
    rotulo: 'Carteira de criptomoeda', exemplo: 'Endereço BTC, ETH, TRON…',
    limpar: (v) => v.trim(),
    fontes: [
      { n: 'Blockchair (detecta a rede)', u: 'https://blockchair.com/search?q={q}' },
      { n: 'mempool.space (BTC)', u: 'https://mempool.space/address/{q}' },
      { n: 'WalletExplorer (BTC)', u: 'https://www.walletexplorer.com/address/{q}' },
      { n: 'Etherscan (ETH)', u: 'https://etherscan.io/address/{q}' },
      { n: 'Tronscan (TRON/USDT)', u: 'https://tronscan.org/#/address/{q}' },
      { n: 'BscScan (BNB)', u: 'https://bscscan.com/address/{q}' },
      { n: 'Chainabuse (denúncias)', u: 'https://www.chainabuse.com/address/{q}' },
    ],
  },
};

/** Monta os links da Pesquisa rápida para um tipo e um termo. */
function osintLinks(tipo, termo) {
  const def = OSINT_BUSCAS[tipo];
  if (!def) return [];
  const q = (def.limpar ? def.limpar(termo) : termo.trim());
  if (!q) return [];
  const enc = encodeURIComponent(q);
  const q55 = encodeURIComponent(q.startsWith('55') ? q : '55' + q);
  return def.fontes.map((f) => {
    let url;
    if (f.fn) url = f.fn(q);
    else if (f.gfn) url = 'https://www.google.com/search?q=' + encodeURIComponent(f.gfn(q));
    else if (f.g) url = 'https://www.google.com/search?q=' + encodeURIComponent(f.g.split('{q}').join(q));
    else url = f.u.split('{q55}').join(q55).split('{q}').join(enc);
    return { nome: f.n, url };
  });
}

export { OSINT_CATEGORIAS, OSINT_BUSCAS, osintLinks };
