# Monitoramento de processos (DataJud + DJEN + Telegram + IA)

O usuário cadastra números de processos no app (**Processos monitorados**). O servidor verifica cada processo periodicamente e, quando há novidade, envia uma mensagem no Telegram com um resumo em linguagem simples gerado por IA. Os alertas também ficam visíveis no app.

| Fonte | O que traz | Observações |
|---|---|---|
| [API Pública do DataJud (CNJ)](https://datajud-wiki.cnj.jus.br/api-publica/) | Classe, vara, assuntos e **movimentações** | Base com atraso de dias em relação ao tribunal; processos sigilosos não aparecem; a chave pública tem limite de consultas (HTTP 429) |
| [DJEN — Diário de Justiça Eletrônico Nacional](https://comunica.pje.jus.br) | **Intimações**, citações e editais publicados | Bloqueia acessos de fora do Brasil: as funções rodam na região **sa-east-1 (São Paulo)** |
| [Claude (Anthropic)](https://platform.claude.com) | Resumo em linguagem simples | Modelo padrão: Claude Opus 5.5, com esforço baixo. Sem chave configurada, os alertas saem sem resumo |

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

### 3. Chave da API do Claude

Crie uma chave em [platform.claude.com](https://platform.claude.com) → **API Keys** e cadastre um meio de pagamento.

Custo estimado com o Claude Opus 5.5: cerca de US$ 0,01 a 0,02 por alerta. Para reduzir, defina o secret `RESUMO_MODEL=claude-haiku-5-5`, bem mais barato.

### 4. Publicar as funções

No computador, na pasta do repositório, com Node.js instalado:

```bash
npx supabase login
npx supabase link --project-ref chnrhbuwlmwcfkpukery
npx supabase functions deploy processos telegram-webhook monitorar-processos
```

O arquivo `supabase/config.toml` já desliga a verificação automática de JWT dessas três funções. Cada uma valida o acesso por conta própria:
- `processos`: sessão do usuário, só e-mails `.gov.br`;
- `telegram-webhook`: segredo do webhook;
- `monitorar-processos`: segredo do agendamento.

### 5. Secrets das funções

Em **Edge Functions → Secrets** no painel, ou pela linha de comando:

```bash
npx supabase secrets set \
  TELEGRAM_BOT_TOKEN="token do BotFather" \
  TELEGRAM_BOT_USERNAME="PlantaoCheckAlertasBot" \
  TELEGRAM_WEBHOOK_SECRET="$(openssl rand -hex 24)" \
  CRON_SECRET="$(openssl rand -hex 24)" \
  ANTHROPIC_API_KEY="sua chave da Anthropic"
```

Anote os valores de `TELEGRAM_WEBHOOK_SECRET` e `CRON_SECRET`: eles serão usados nos passos 6 e 7.

Opcionais:
- `RESUMO_MODEL`: modelo do resumo (padrão `claude-opus-5-5`).
- `MONITOR_LOTE`: processos por execução (padrão 3).
- `MONITOR_INTERVALO_H`: horas entre verificações (padrão 4).
- `DATAJUD_API_KEY`: troque se o CNJ mudar a chave pública.

### 6. Ligar o bot à função

Abra no navegador, substituindo `TOKEN` e `SEGREDO` (o valor de `TELEGRAM_WEBHOOK_SECRET`):

```
https://api.telegram.org/botTOKEN/setWebhook?url=https://chnrhbuwlmwcfkpukery.supabase.co/functions/v1/telegram-webhook&secret_token=SEGREDO
```

A resposta deve ser `{"ok":true,"result":true,"description":"Webhook was set"}`.

### 7. Agendamento

No **SQL Editor**:

1. Guarde o segredo do agendamento no Vault, com o mesmo valor de `CRON_SECRET`:
   ```sql
   select vault.create_secret('VALOR_DO_CRON_SECRET', 'pc_cron_secret');
   ```
2. Execute [`supabase/migrations/005_agendamento_monitoramento.sql`](../supabase/migrations/005_agendamento_monitoramento.sql).

Para acompanhar: `select * from cron.job_run_details order by start_time desc limit 20;` e os logs de cada função em **Edge Functions → Logs**.

## Teste

1. No app, abra **Processos monitorados** → **Conectar Telegram** → **Abrir o Telegram** → **Iniciar**.
2. Toque em **Enviar mensagem de teste**.
3. Cadastre um processo. A mensagem "Processo cadastrado no monitoramento" deve chegar com a situação atual.
4. Use **Verificar agora** para forçar uma verificação.

Se aparecer *"DJEN recusou o acesso (HTTP 403)"*, a função não rodou em São Paulo. O app e o agendamento já pedem a região `sa-east-1`; confira se o projeto não restringe regiões.

## Privacidade

- Cada usuário só vê os próprios processos e alertas (RLS).
- Os números de processo e os textos públicos das movimentações e intimações são enviados à API da Anthropic para gerar o resumo. A instrução da IA proíbe repetir nomes, CPF, RG e endereços no resumo.
- O Telegram recebe o número do processo, a vara, as movimentações e o resumo.
- Para parar: remova o processo no app ou envie `/desconectar` ao bot.
