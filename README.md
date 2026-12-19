# PlantãoCheck

Sistema de apoio ao plantão policial da Polícia Civil do Estado de São Paulo (PCSP), desenvolvido como Progressive Web App (PWA) e hospedado via GitHub Pages.

**URL:** https://gabriel-mvl.github.io/plantao-check/

---

## Visão Geral

O PlantãoCheck é uma ferramenta prática para uso durante o plantão policial, combinando checklists de ocorrência, modelos de documentos oficiais, modelos de texto para boletins de ocorrência, e referências jurídicas e operacionais. O acesso é restrito a e-mails institucionais `.gov.br` via autenticação por código enviado ao e-mail.

---

## Stack Técnica

| Camada | Tecnologia |
|--------|-----------|
| Hospedagem | GitHub Pages |
| Frontend | HTML, CSS e JavaScript puro (sem frameworks nem build) |
| Autenticação | Supabase Auth — e-mail institucional + senha; código por e-mail no primeiro acesso e na redefinição |
| Autorização | Row Level Security no Postgres: cada usuário só acessa os próprios registros |
| Banco de dados | Supabase (perfil/lotação, checklists em andamento e histórico, checklists personalizados) |
| PWA | Service Worker + Web App Manifest, funciona offline |
| Interface | Fontes IBM Plex e ícones Lucide servidos localmente; tema claro, escuro ou do sistema |
| Documentos | Motor PCDoc (HTML para impressão com cabeçalho PCSP) |

---

## Autenticação e segurança

- Acesso só com **e-mail `.gov.br`**, verificado no servidor (gatilho em `auth.users` e políticas RLS).
- **Primeiro acesso:** código enviado por e-mail (pode levar alguns minutos; novo código só a cada 3 minutos) → o usuário cria a senha.
- **Demais acessos:** e-mail + senha. **Esqueci minha senha:** código por e-mail → nova senha. A senha também pode ser trocada em Ajustes.
- O código de acesso é gerado, enviado e conferido pelo Supabase; o navegador nunca o conhece.
- Sessão gerenciada pelo Supabase (token renovado automaticamente); "Sair" encerra a sessão.
- Nome, cargo e lotação ficam no perfil vinculado ao e-mail (tabela `perfis`) e são pedidos no primeiro acesso.
- Todas as tabelas com RLS; a chave publicável do repositório não dá acesso a dados sem login.
- Texto digitado é escapado antes de ser inserido no HTML de documentos, modelos e listas.
- No primeiro acesso o usuário informa **departamento e unidade**; a lotação fica na tabela `perfis`, pode ser alterada em **Ajustes** e preenche automaticamente o cabeçalho dos documentos e o campo "Delegacia" dos e-mails.

Configuração do Supabase (SQL, e-mail, senha, URLs): **[docs/CONFIGURACAO-SUPABASE.md](docs/CONFIGURACAO-SUPABASE.md)**.

---

## Estrutura de Arquivos

```
plantao-check/
├── index.html              # Acesso: senha, primeiro acesso e redefinição por código
├── app.html                # App (rotas por hash: #/checklists, #/ajustes…)
├── pre-atendimento.html    # Formulário de pré-atendimento
├── sobre.html              # Sobre o projeto
├── manifest.json / sw.js   # PWA e cache offline
├── css/style.css           # Design system (tokens claro/escuro, componentes)
├── css/print.css           # Impressão do checklist
├── fonts/                  # IBM Plex Sans/Mono (OFL)
├── vendor/supabase.js      # supabase-js 2.49.4 (UMD)
├── supabase/migrations/    # SQL: RLS, perfis, monitoramento de processos e agendamento
├── supabase/functions/     # Funções do servidor (Deno): processos, contas-email, telegram-webhook, monitorar-processos
├── scripts/                # sincronizar-bot.mjs (osint/mídia para o bot) importar-mailaccess.mjs (sites do MailAccess) e importar-maigret.mjs (sites do Maigret)
├── docs/                   # Configuração do Supabase
└── js/
    ├── theme.js            # Tema claro/escuro/sistema
    ├── icons.js            # Ícones Lucide (SVG inline)
    ├── supabase.js         # Cliente, Auth e acesso a dados
    ├── auth.js             # Tela de login
    ├── catalog.js          # Catálogo único (menu, início e busca) e links
    ├── app.js              # Rotas, telas, busca global, ajustes, sincronização
    ├── checklists.js       # Checklists de ocorrência + referências
    ├── templates.js        # Modelos de texto e de e-mail
    ├── artigos.js          # Legislação
    ├── quesitos.js         # Quesitos periciais
    ├── bopm.js             # Códigos de ocorrência (R.O./BOPM)
    ├── pcsp-units.js       # Unidades da PCSP
    ├── pcsp-doc.js         # Motor de documentos (PCDoc) + documentos
    └── pcsp-doc-certidao.js
```

---

## Funcionalidades

### 🟦 Seção: Plantão

| Recurso | Descrição |
|---------|-----------|
| **Checklist de Ocorrência** | Seleção do tipo de ocorrência (flagrante, vítima, TCO etc.) com checklist interativo por seções. Suporte a observações por item. |
| **Histórico** | Checklists finalizados e em andamento, salvos na conta; podem ser reabertos em qualquer aparelho. |
| **Orientações Gerais** | Referência rápida com regras e procedimentos do plantão (menores, flagrante, acidentes, audiência de custódia etc.). |
| **Tabela IC / IML** | Tabela de natureza e objetivo das requisições periciais por tipo de ocorrência. |

---

### 🟦 Seção: Ferramentas

| Recurso | Descrição |
|---------|-----------|
| **Modelos de E-mail** | Modelos de comunicações institucionais preenchíveis (IML, Seccional, CEPOL, DPM etc.). |
| **Quesitos Periciais** | Manual oficial PCSP de quesitos por tipo de crime, com busca. |
| **Legislação** | Artigos de lei organizados por tema, com busca e cópia rápida. |
| **Pré-Atendimento** | Formulário de triagem para coleta inicial de dados da ocorrência antes da lavratura. |
| **Códigos de ocorrência** | Tabela de naturezas do R.O./BOPM (PMESP/GCM), com busca. |
| **Processos monitorados** | Cadastro de números de processos; alertas no Telegram com novas movimentações (API Pública do DataJud/CNJ) e intimações (DJEN), cada um com resumo em linguagem simples gerado por regras, sem IA e sem custo. O bot também gerencia os processos por botões e oferece consulta de IP/domínio/e-mail com PDF, análise de metadados de arquivos e pesquisa OSINT. Configuração em [docs/MONITORAMENTO-PROCESSOS.md](docs/MONITORAMENTO-PROCESSOS.md) |
| **OSINT — fontes abertas** | 129 fontes de pesquisa em 14 categorias (buscadores, redes sociais, usuário/e-mail/telefone, imagens, mapas, empresas/CNPJ, justiça, transparência, veículos, domínios/IP, criptomoedas, vazamentos, procurados, guias), com foco no Brasil. Inclui **Pesquisa rápida**: digita-se nome, usuário, e-mail, telefone, CNPJ, domínio, IP ou carteira e abre-se a mesma busca em várias fontes. Inspirada no [QueryTool](https://github.com/osintshifu/querytool), de ORYON (nenhum código copiado). Catálogo em `js/osint.js` |
| **Registro de evidência digital** | Seção *Investigação digital*. Três situações com termo próprio: conteúdo em fonte aberta na internet (URL, plataforma, perfil, Wayback), arquivos entregues por vítima ou testemunha (assinado também pelo entregante) e conteúdo exibido em celular (possuidor, base do acesso, devolução). Hash SHA-256 por arquivo calculado no aparelho, lista de hashes em .txt e conferência de integridade em lote (aceita o formato `sha256sum`). `js/digital-evidencia.js` |
| **Provedor por IP, domínio ou e-mail** | Consulta RDAP (Registro.br, LACNIC, ARIN etc.), ipinfo.io e DNS do Google direto do navegador: titular, CNPJ, ASN, contato de abuso, hospedagem, servidor de e-mail. Converte fuso (UTC/Brasília), alerta sobre CGNAT e porta lógica e gera ofício de dados cadastrais e representação (art. 22 do Marco Civil). Gera **relatório em PDF** com as fontes consultadas, horário, hash SHA-256 de cada resposta, QR codes de conferência (WHOIS do Registro.br, ICANN, RDAP) e anexo com as respostas completas. `js/digital-provedor.js` |
| **Requisições às plataformas** | Canais oficiais para autoridades (Meta, WhatsApp, Google, Apple, Microsoft, TikTok, X, Telegram, Discord e outros), quadro do que exige ordem judicial e gerador de pedido de preservação, dados cadastrais e emergência. |
| **Contas vinculadas a e-mail** | Verifica em quais de ~200 sites um e-mail tem cadastro, consultando as telas públicas de cadastro e de entrada a partir do servidor (função `contas-email`), sem avisar o titular. Cada "encontrado" passa por prova de controle com um e-mail inventado. Complementa com Gravatar, GitHub, chave PGP, vazamentos (XposedOrNot), infostealer (Hudson Rock) e provedor do e-mail (MX). Progresso em tempo real e relatório em PDF; também no bot (`/contas`). Motor portado do [MailAccess](https://github.com/KatrielMoses/MailAccess), de Katriel Moses (MIT); atualize as definições com `node scripts/importar-mailaccess.mjs pasta/data versão`. `js/digital-contas.js` e `supabase/functions/_shared/contas.ts` |
| **Perfis por nome de usuário** | Procura o mesmo apelido em ~650 sites (redes sociais, fóruns, jogos, serviços brasileiros), abrindo o endereço público do perfil a partir do servidor (função `contas-email`, `{"tipo":"usuario"}`). Cada perfil encontrado passa por prova de controle com um apelido inventado. Relatório em PDF; também no bot (`/usuario`). Base de sites e regras de detecção do [Maigret](https://github.com/soxoj/maigret), de soxoj (MIT); atualize com `node scripts/importar-maigret.mjs maigret/resources/data.json versão`. `js/digital-usuario.js` e `supabase/functions/_shared/usuario.ts` |
| **Telefone e ofício à operadora** | Analisa número brasileiro (DDD, região via BrasilAPI, celular/fixo, formatos), abre pesquisas (ABR Telecom para operadora atual e portabilidade, aparelho impedido, WhatsApp, Telegram, buscadores) e gera ofício de requisição de dados cadastrais à operadora com o fundamento escolhido (Lei 12.850/13, art. 15; Lei 9.613/98, art. 17-B; CPP, art. 13-A; Lei 12.830/13, art. 2º, § 2º). Também no bot (`/telefone`). Verificação de contas por telefone não é oferecida: os serviços fecharam as consultas públicas. `js/digital-telefone.js` |
| **Coleta em redes sociais** | Indica as extensões de coleta do *Manual de Investigação Digital* (Guilherme Caselli) para Facebook, Instagram, TikTok e Telegram, com instalação e cautelas (só links; o código delas não é incluído). Confere a integridade das exportações (SHA-256/SHA-512 contra o `SHA256SUMS` ou manifesto da ferramenta) com certidão para impressão, e cruza listas de amigos/seguidores/membros (JSON ou CSV) para achar perfis em comum, com relatório e CSV. Tudo no aparelho. `js/digital-coleta.js` |
| **Extrator de dados de texto** | Cole uma conversa, boletim ou relato (ou abra .txt/.csv/.json/.html/.eml, como a conversa exportada do WhatsApp) e o app separa PIX copia e cola (decodificado, com conferência do CRC), boletos (banco, valor, vencimento), chaves PIX aleatórias, CPF e CNPJ válidos, processos CNJ, carteiras cripto, telefones, placas, agência/conta, bancos, perfis, links, IPs públicos, rastreios dos Correios e coordenadas — cada um com o trecho em que aparece e atalho para a ferramenta certa. Relatório com hash SHA-256 do texto e CSV. Tudo no aparelho. Padrões adaptados do OSINT Brazuca Regex (MIT). `js/digital-extrator.js` |
| **Carteira de criptomoeda** | Bitcoin, TRON (TRX/USDT-TRC20) e Ethereum (ETH/USDT-ERC20) por APIs públicas das redes (Blockstream, TronGrid, Ethplorer): saldo, datas, movimentações e as carteiras com que o endereço mais trocou valores, para seguir o dinheiro até a corretora. Links para explorador, Arkham e Chainabuse, relatório e ofício à corretora (dados cadastrais e preservação; extratos e bloqueio dependem de ordem judicial). `js/digital-cripto.js` |
| **Análise de site suspeito** | Para lojas falsas e phishing, pelo servidor (função `contas-email`, `{"tipo":"site"}`): data de registro e titular (RDAP), primeiro certificado SSL e outros domínios do mesmo certificado (crt.sh), redirecionamentos, IP e DNS, histórico no Arquivo da Web, plataforma da loja e o que a página publica (CNPJ, WhatsApp, e-mails, PIX, carteiras, redes e códigos de Google Analytics/Tag Manager/Meta Pixel que ligam sites do mesmo responsável). Alertas para domínio recente e redirecionamento oculto; bloqueia endereços internos. Verificações inspiradas no web-check (MIT). `js/digital-site.js`, `supabase/functions/_shared/site.ts` |
| **Metadados e sinais de IA** | Lê no aparelho, sem enviar o arquivo: formato real (assinatura do arquivo × extensão), EXIF/XMP/IPTC completos, ajustes da câmera, número de série, GPS com direção e precisão, miniatura embutida (alerta de recorte), qualidade JPEG estimada, indícios de captura de tela e Análise de Nível de Erro (ELA). Procura marcas de imagem gerada por IA: IPTC `digitalSourceType`, credenciais C2PA, parâmetros do Stable Diffusion e ComfyUI e menções a Midjourney, DALL·E, Firefly, Gemini, Meta AI e outros. A ausência de marcas não prova autenticidade. Endereço aproximado opcional (OpenStreetMap). Relatório em PDF. `js/digital-metadados.js` (regras em `js/midia-nucleo.js`, compartilhadas com o bot) |
| **Busca global** | `Ctrl + K` (ou `/`) procura em atalhos, checklists, e-mails, quesitos, artigos, códigos e links. |

---

### 🟦 Seção: Documentos Oficiais

Documentos gerados com cabeçalho oficial PCSP (brasão + unidade selecionada), prontos para impressão ou PDF.

| Documento | Campos principais |
|-----------|------------------|
| **Autorização de Coleta de Sangue** | Dados do condutor, CPF, data |
| **Autorização de Extração de Celular** | Qualidade (indiciado/investigado/parte), dados do aparelho, endereço via CEP |
| **Termo de Pedido de MPU** | Vítima, autor, questionário de 18 perguntas e medidas protetivas requeridas. Pode ser gerado a partir do FONAR: as perguntas equivalentes (2, 4, 5, 8, 9, 11, 13 e 17), o BO, os nomes e a unidade vêm preenchidos, e o que falta fica destacado em vermelho claro |
| **Liberação de Corpo Necropsiado** | Termo de declarações + autorização (Portarias DGP-10 e 13/93) no layout do modelo; autorização em uma folha, com brasão em marca d'água; endereço pelo CEP |
| **Autorização de Entrada em Residência** | Declarante, endereço, policial responsável (opcional) |
| **FONAR** | Formulário Nacional de Avaliação de Risco (modelo SSP 97/20): identificação, blocos I a IV (perguntas 1 a 27, com 7.a/7.b e 16.a–c), preenchimento pelo profissional e Parte II. Em branco para a vítima ou preenchido no sistema |
| **Troca de Plantão** | Lista dinâmica de trocas (data + turno + carreira + nome), assinaturas individuais, bloco "Nada a opor" com delegado titular centralizado |

**Motor PCDoc:** todos os documentos podem ser impressos ou **copiados com formatação** (negrito, parágrafos) para colar no Word ou no sistema. Usam o mesmo motor (`pcsp-doc.js`) com seletor de departamento → unidade (pré-preenchido com a lotação do perfil), campos configuráveis por documento, pré-visualização inline e botão de impressão/PDF.

---

### 🟦 Seção: Modelos de Texto

Textos gerados automaticamente para inserção em boletins de ocorrência, com campos preenchíveis via modal.

| Modelo | Descrição |
|--------|-----------|
| **Captura de Procurado** | Histórico completo de captura, adaptado por gênero do capturado e tipo de condutor |
| **Autorização de Contato** | Autorização da vítima para contato via WhatsApp e/ou e-mail |
| **Fotografias de Lesões** | Dois caminhos: lesões aparentes (autoriza fotografação) ou sem lesões (prejudicada + orientação IML) |
| **Representação Criminal** | Três caminhos: representa agora / não representa + autoria conhecida / não representa + autoria desconhecida. Prazo do art. 38 CPP |
| **Medida Protetiva** | Seleção múltipla de 12 medidas da Lei Maria da Penha com texto jurídico completo gerado |
| **Lavratura de TCO** | Texto do Termo Circunstanciado adaptado para 1 pessoa ou mais de 1 pessoa (art. 69/71 Lei 9.099/95) |
| **Auto de Constatação Preliminar** | Quesitos aos peritos com seleção de uma ou mais substâncias; concordância automática de número e gênero |
| **Auto de Constatação Preliminar** | Quesitos aos peritos com seleção de uma ou mais substâncias; concordância automática de número e gênero |
| **Vida Pregressa** | Escolha entre peça conjunta (texto corrido) e peça separada ("Informações sobre a vida pregressa", respostas em negrito, cópia com formatação). Art. 6º, IX, CPP — 25 campos com perguntas em caixa baixa e respostas em CAIXA ALTA. Campos fechados com radio buttons (sim/não/prejudicado), campos abertos para respostas descritivas. Botão de compartilhamento via WhatsApp |
| **Histórico de Desaparecimento** | Histórico completo com 25+ campos, 7 parágrafos corridos, adaptado por gênero do comunicante e do desaparecido. Inclui campos sensíveis (transtorno mental, intenção, ameaças, suspeito) |

---

### 🟦 Seção: Links Úteis

Links diretos para sistemas policiais, exibidos inline na home e na sidebar:

- **BNMP** — Banco Nacional de Mandados de Prisão (CNJ)
- **Córtex** — Plataforma integrada de segurança pública (MJ)
- **Infoseg** — Sistema Nacional de Informações de Segurança (SINESP)
- **Muralha Paulista** — Sistema operacional de monitoramento (SP)
- **TJ-SP** — Portal de serviços do Tribunal de Justiça de São Paulo
- **Unidades PC-SP** — Consulta de unidades da Polícia Civil de SP

---

## PWA

- Instalável em dispositivos móveis via banner exibido automaticamente
- Funciona offline após o primeiro acesso (páginas, documentos, fontes e ícones em cache); o progresso dos checklists é salvo no aparelho e sincronizado quando a conexão volta
- Ícones 192×192 e 512×512

---

## Configuração de Infraestrutura

- **Supabase:** autenticação (código por e-mail + senha), banco e RLS — passo a passo em [docs/CONFIGURACAO-SUPABASE.md](docs/CONFIGURACAO-SUPABASE.md).
- **Brevo:** usado como servidor SMTP do Supabase para envio dos códigos.
- O antigo Cloudflare Worker `plantaocheck-email` não é mais utilizado e deve ser desativado.

---

## Padrões de Desenvolvimento

### Motor PCDoc (`pcsp-doc.js`)
Cada documento é definido como um objeto `PCSP_DOCS.nomeDoc` com:
- `id`, `titulo`, `subtitulo`, `icone`
- `campos`: array de campos (`text`, `select`, `toggle`, `address`, `radio`, `multiselect`)
- `gerar(campos, u)`: função que retorna o corpo HTML do documento
- `customModal: true` para documentos com modal próprio (ex: Troca de Plantão)

### Motor de Templates (`templates.js`)
Cada modelo é definido em `TEMPLATES.nomeTemplate` com:
- `title`: título exibido no modal
- `fields`: array de campos (`text`, `select`, `radio`, `multiselect`) com suporte a `showIf` para visibilidade condicional
- `generate(f)`: função que retorna o texto gerado (string pura)
- `renderAsHtml: true` para modelos que retornam HTML

### Convenções
- CSS inline nos templates de documento (sem dependência de classes externas)
- Arquivos em UTF-8; textos novos podem usar acentuação direta
- Todo campo de radio usa `value` com acentuação correta para saída no texto gerado
- Campos opcionais marcados com `required: false`

## Desenvolvido por

Gabriel Vital — [brasilemregra.com.br](https://brasilemregra.com.br)

## Licença

Código aberto sob a [Licença MIT](LICENSE): pode usar, copiar, modificar e redistribuir, inclusive em outros órgãos, desde que mantenha o aviso de copyright e dê o crédito ao autor. Tradução, guia de atribuição e o que a licença não cobre (como o brasão e os nomes oficiais da PCSP) em [LICENCA.md](LICENCA.md). Componentes de terceiros: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
