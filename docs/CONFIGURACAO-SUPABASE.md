# Configuração do Supabase (login e banco)

A partir da versão 4, o login e a proteção dos dados são feitos pelo **Supabase Auth** com **Row Level Security (RLS)**.
Siga os passos abaixo **antes** de publicar esta versão no GitHub Pages — sem eles, ninguém consegue entrar.

Projeto: `https://chnrhbuwlmwcfkpukery.supabase.co`

---

## 1. Banco de dados

1. Abra **SQL Editor** no painel do Supabase.
2. Cole e execute o conteúdo de [`supabase/migrations/001_auth_rls_perfis.sql`](../supabase/migrations/001_auth_rls_perfis.sql).

O script:

- cria a função `email_permitido()` (e-mails terminados em `.gov.br`, regra do login por código);
- adiciona um gatilho em `auth.users` que **recusa no servidor** cadastros fora da regra (a migração 002 libera o Google para qualquer conta);
- liga o RLS em `plantoes`, `ocorrencias`, `checklists_custom` e na nova tabela `perfis` (lotação): cada usuário só lê e grava os próprios registros;
- remove o acesso do papel `anon` (a chave pública sozinha não lê mais nada).

> Para mudar quem pode entrar, altere apenas a função `public.email_permitido` e a constante `EMAIL_PERMITIDO` em `js/supabase.js`.

## 2. Login por código (e-mail)

**Authentication → Sign In / Providers → Email**

- *Enable Email provider*: ligado
- *Email OTP Length*: `6`
- *Email OTP Expiration*: `900` (15 min) ou o que preferir

**Authentication → Emails → Templates → Magic Link** — o e-mail precisa conter o código (`{{ .Token }}`), não só o link. Sugestão:

- Assunto: `Seu código de acesso ao PlantãoCheck`
- Corpo:

```html
<h2>PlantãoCheck</h2>
<p>Use o código abaixo para entrar:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;font-family:monospace">{{ .Token }}</p>
<p>O código expira em alguns minutos. Se você não pediu este acesso, ignore esta mensagem.</p>
```

Faça o mesmo no template **Confirm signup** (usado no primeiro acesso de cada e-mail).

### SMTP (obrigatório em produção)

O servidor de e-mail padrão do Supabase envia poucas mensagens por hora. Configure o **Brevo** como SMTP em
**Authentication → Emails → SMTP Settings**:

| Campo | Valor |
|---|---|
| Host | `smtp-relay.brevo.com` |
| Port | `587` |
| Username | login SMTP do Brevo |
| Password | chave **SMTP** do Brevo (não é a chave de API) |
| Sender email | `plantaocheck@gmail.com` (ou um domínio verificado no Brevo) |

## 3. Login com Google

1. No [Google Cloud Console](https://console.cloud.google.com/apis/credentials), crie um **ID do cliente OAuth** do tipo *Aplicativo da Web*.
   - *URIs de redirecionamento autorizados*: `https://chnrhbuwlmwcfkpukery.supabase.co/auth/v1/callback`
2. No Supabase, **Authentication → Sign In / Providers → Google**: ligue e cole o *Client ID* e o *Client Secret*.

Qualquer conta Google pode entrar (regra da migração 002). O login por código continua restrito a e-mails `.gov.br`.

### 3.1 Migração 002 — Google para qualquer conta

No **SQL Editor**, execute [`supabase/migrations/002_google_qualquer_conta.sql`](../supabase/migrations/002_google_qualquer_conta.sql). Ela:

- permite o cadastro de contas Google com qualquer e-mail;
- mantém o bloqueio no servidor para cadastros por código com e-mail fora de `.gov.br`;
- simplifica as políticas de RLS: cada usuário continua vendo só os próprios registros.

## 4. URLs permitidas

**Authentication → URL Configuration**

- *Site URL*: `https://gabriel-mvl.github.io/plantao-check/`
- *Redirect URLs*:
  - `https://gabriel-mvl.github.io/plantao-check/index.html`
  - `http://localhost:8765/index.html` (opcional, para testes locais com `python3 -m http.server 8765`)

## 5. Desativar o fluxo antigo

O login antigo gerava o código no navegador e enviava pelo Cloudflare Worker `plantaocheck-email`. Ele não é mais usado:

1. Desative/exclua o Worker no painel da Cloudflare (ele aceita pedidos de qualquer origem para enviar e-mails a endereços `.gov.br`).
2. Revogue a chave de API do Brevo usada pelo Worker (`BREVO_API_KEY`).

## 6. Dados antigos

Até esta versão o RLS estava desligado e a chave pública permitia ler e alterar todas as linhas de `plantoes`, `ocorrencias` e `checklists_custom`. Avalie se houve acesso indevido (logs em **Logs → API**) e, se necessário, trate como incidente de dados pessoais (LGPD). As linhas existentes continuam vinculadas ao e-mail do usuário e voltam a aparecer no histórico quando ele entra com o mesmo e-mail.
