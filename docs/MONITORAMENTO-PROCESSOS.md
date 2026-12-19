# Monitoramento de processos (DataJud + DJEN + Telegram)

O usuário cadastra números de processos no app (**Processos monitorados**). O servidor verifica cada processo periodicamente e, quando há novidade, envia uma mensagem no Telegram com um resumo em linguagem simples. Os alertas também ficam visíveis no app.

| Fonte | O que traz | Observações |
|---|---|---|
| [API Pública do DataJud (CNJ)](https://datajud-wiki.cnj.jus.br/api-publica/) | Classe, vara, assuntos e **movimentações** | Base com atraso de dias em relação ao tribunal; processos sigilosos não aparecem; a chave pública tem limite de consultas (HTTP 429) |
| [DJEN — Diário de Justiça Eletrônico Nacional](https://comunica.pje.jus.br) | **Intimações**, citações e editais publicados | Bloqueia acessos de fora do Brasil: as funções rodam na região **sa-east-1 (São Paulo)** |

**Resumo sem IA e sem custo.** O resumo é feito por regras no próprio servidor (`supabase/functions/_shared/resumo.ts`): traduz os nomes padronizados das movimentações do CNJ (mandado de prisão, recebimento da denúncia, sentença, audiência, arquivamento…) e procura no texto das intimações prazos, datas de audiência, mandados, decisões e sentenças. Nenhum dado vai para serviço de IA. Para incluir novos casos, acrescente regras em `REGRAS`.

## Como funciona

- **Cadastro:** a função `processos` valida o número CNJ (dígito verificador), descobre o tribunal, faz a primeira leitura e envia no Telegram uma mensagem com a situação atual. A primeira leitura **não gera alertas**: só registra o que já existe.
- **Verificação automática:** o agendamento (`pg_cron`) chama `monitorar-processos` a cada 10 minutos. Cada chamada verifica até 3 processos, priorizando os verificados há mais tempo. Cada processo é revisto, em média, a cada 4 horas.
- **Alertas:** movimentações novas do DataJud são agrupadas em um alerta por verificação. Cada comunicação nova do DJEN, publicada a partir do cadastro, gera um alerta. Nada é enviado duas vezes.
- **Telegram:** o usuário toca em **Conectar Telegram** no app, abre o bot e toca em **Iniciar**. O vínculo usa um código de uso único que vale 15 minutos.

## Configuração (uma vez)

### 1. Banco de dados

No **SQL Editor** do Supabase, execute [`supabase/migrations/004_processos_monitorados.sql`](../supabase/migrations/004_processos_monitorados.sql).

### 2. Bot do Telegram

1. No Telegram, abra o [@BotFather](https://t.me/BotFather) e envie `/newbot`.
2. Escolha o nome (ex.: *PlantãoCheck Alertas*) e o usuário do bot, que precisa terminar em `bot` (ex.: `PlantaoCheckAlertasBot`).
3. Guarde o **token** que o BotFather devolve. Ele dá controle total do bot: não compartilhe.

### 3. Publicar as funções

No computador, na pasta do repositório, com Node.js instalado:

```bash
npx supabase login
npx supabase link --project-ref chnrhbuwlmwcfkpukery
npx supabase functions deploy processos contas-email telegram-webhook monitorar-processos
```

O arquivo `supabase/config.toml` já desliga a verificação automática de JWT dessas três funções. Cada uma valida o acesso por conta própria:
- `processos`: sessão do usuário, só e-mails `.gov.br`;
- `telegram-webhook`: segredo do webhook;
- `monitorar-processos`: segredo do agendamento.

### 4. Secrets das funções

Em **Edge Functions → Secrets** no painel, ou pela linha de comando:

```bash
npx supabase secrets set \
  TELEGRAM_BOT_TOKEN="token do BotFather" \
  TELEGRAM_BOT_USERNAME="PlantaoCheckAlertasBot" \
  TELEGRAM_WEBHOOK_SECRET="$(openssl rand -hex 24)" \
  CRON_SECRET="$(openssl rand -hex 24)"
```

Anote os valores de `TELEGRAM_WEBHOOK_SECRET` e `CRON_SECRET`: eles serão usados nos passos 5 e 6.

Opcionais:
- `APP_URL`: endereço do app (padrão `https://gabriel-mvl.github.io/plantao-check/`), usado nos botões e no brasão dos relatórios.
- `MONITOR_LOTE`: processos por execução (padrão 3).
- `MONITOR_INTERVALO_H`: horas entre verificações (padrão 4).
- `DATAJUD_API_KEY`: troque se o CNJ mudar a chave pública.

### 5. Ligar o bot à função

Abra no navegador, substituindo `TOKEN` e `SEGREDO` (o valor de `TELEGRAM_WEBHOOK_SECRET`):

```
https://api.telegram.org/botTOKEN/setWebhook?url=https://chnrhbuwlmwcfkpukery.supabase.co/functions/v1/telegram-webhook&secret_token=SEGREDO&allowed_updates=["message","callback_query"]
```

`allowed_updates` precisa incluir `callback_query`, senão os botões do bot não respondem. Os comandos do menu (`/menu`, `/processos`…) são registrados pela própria função.

A resposta deve ser `{"ok":true,"result":true,"description":"Webhook was set"}`.

### 6. Agendamento

No **SQL Editor**:

1. Guarde o segredo do agendamento no Vault, com o mesmo valor de `CRON_SECRET`:
   ```sql
   select vault.create_secret('VALOR_DO_CRON_SECRET', 'pc_cron_secret');
   ```
2. Execute [`supabase/migrations/005_agendamento_monitoramento.sql`](../supabase/migrations/005_agendamento_monitoramento.sql).

Para acompanhar: `select * from cron.job_run_details order by start_time desc limit 20;` e os logs de cada função em **Edge Functions → Logs**.

## Funções do bot

Disponíveis para quem conectou o Telegram ao app:

| Comando | O que faz |
|---|---|
| `/menu` | Menu com botões |
| `/processos` | Lista os processos; cada um mostra as últimas movimentações e os botões Verificar agora, Pausar/Retomar e Remover |
| `/acompanhar número apelido` | Cadastra um processo (ou só cole o número) |
| `/ip` alvo | Titular, CNPJ, contato de abuso e hospedagem de IP, domínio ou e-mail, com relatório em PDF (fontes, SHA-256 e QR codes) |
| `/contas` e-mail | Em quais de ~200 sites o e-mail tem cadastro, vazamentos, infostealer e perfis públicos, com relatório em PDF |
| `/usuario` apelido | Em quais de ~650 sites o nome de usuário tem perfil (base do Maigret), com relatório em PDF |
| `/telefone` número | DDD, região, tipo de linha, pesquisas e link para o ofício à operadora no app |
| `/buscar` termo | Links de pesquisa OSINT para o tipo detectado (nome, usuário, e-mail, telefone, CNPJ…) |
| `/midia` | Envie foto ou vídeo **como arquivo**: hash SHA-256, metadados, GPS e sinais de IA, com relatório em PDF (até 20 MB) |
| `/desconectar` | Desfaz o vínculo |

Texto solto também funciona: o bot reconhece número de processo, IP, domínio, e-mail, telefone e @usuário e oferece as opções.

As regras de análise de mídia e os links OSINT são os mesmos do app: `js/midia-nucleo.js` e `js/osint.js` são copiados para `supabase/functions/_shared/gerado/` por `node scripts/sincronizar-bot.mjs`. Rode o script e reimplante as funções sempre que alterar esses arquivos.

A verificação de contas (`/contas` e a tela *Contas vinculadas a e-mail* do app, função `contas-email`) usa as definições de sites do [MailAccess](https://github.com/KatrielMoses/MailAccess) (MIT) em `supabase/functions/_shared/gerado/contas-sites.json`. Para atualizar: baixe o pacote (`pip download --no-deps --no-binary :all: mailaccess`), extraia e rode `node scripts/importar-mailaccess.mjs mailaccess-X.Y.Z/data X.Y.Z`. Ficam de fora as verificações que enviam e-mail ao titular ou dependem de lógica própria em Python. Limite: 8 verificações por usuário a cada 10 minutos (e-mail e nome de usuário somados).

A busca por nome de usuário (`/usuario` e a tela *Perfis por nome de usuário*, mesma função `contas-email` com `{"tipo":"usuario","valor":"apelido"}`) usa a base de sites do [Maigret](https://github.com/soxoj/maigret) (MIT) em `supabase/functions/_shared/gerado/usuario-sites.json`. Para atualizar: baixe a roda (`pip download --no-deps maigret`), extraia e rode `node scripts/importar-maigret.mjs maigret/resources/data.json X.Y.Z [limite]`. Ficam de fora sites desativados, com proteção anti-robô ou que exigem lógica especial; ficam os mais acessados e os de interesse no Brasil (padrão: 650).

A análise de site suspeito (tela *Análise de site suspeito*, mesma função `contas-email` com `{"tipo":"site","valor":"loja.com.br"}`) consulta RDAP, crt.sh, Google Public DNS, Internet Archive e a própria página, com no máximo 10 redirecionamentos e bloqueio de endereços internos/privados. Limite próprio: 20 análises por usuário a cada 10 minutos.

Avatar do bot: no @BotFather, `/setuserpic` → escolha o bot → envie `icons/bot-avatar-640.png`.

## Teste

1. No app, abra **Processos monitorados** → **Conectar Telegram** → **Abrir o Telegram** → **Iniciar**.
2. Toque em **Enviar mensagem de teste**.
3. Cadastre um processo. A mensagem "Processo cadastrado no monitoramento" deve chegar com a situação atual.
4. Use **Verificar agora** para forçar uma verificação.

Se aparecer *"DJEN recusou o acesso (HTTP 403)"*, a função não rodou em São Paulo. O app e o agendamento já pedem a região `sa-east-1`; confira se o projeto não restringe regiões.

## Privacidade

- Cada usuário só vê os próprios processos e alertas (RLS).
- Os dados só circulam entre DataJud, DJEN, Supabase e Telegram. O resumo é gerado no próprio servidor, sem serviço de IA.
- O Telegram recebe o número do processo, a vara, as movimentações e o resumo.
- Nas ferramentas do bot, o termo pesquisado e os arquivos enviados passam pelos servidores do Telegram e do Supabase. Os arquivos são analisados em memória e não são guardados. Em investigação sigilosa, prefira as mesmas ferramentas no app, que rodam no aparelho.
- Para parar: remova o processo no app ou envie `/desconectar` ao bot.
