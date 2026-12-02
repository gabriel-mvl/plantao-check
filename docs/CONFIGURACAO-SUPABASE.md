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
- adiciona um gatilho em `auth.users` que **recusa no servidor** cadastros fora da regra;
- liga o RLS em `plantoes`, `ocorrencias`, `checklists_custom` e na nova tabela `perfis` (lotação): cada usuário só lê e grava os próprios registros;
- remove o acesso do papel `anon` (a chave pública sozinha não lê mais nada).

> Para mudar quem pode entrar, altere apenas a função `public.email_permitido` e a constante `EMAIL_PERMITIDO` em `js/supabase.js`.

## 2. Acesso: código no primeiro acesso, depois senha

Fluxo do app:

1. **Primeiro acesso** — o usuário informa o e-mail `.gov.br` e recebe um código. Ao validar, cria a sua senha.
2. **Demais acessos** — e-mail + senha.
3. **Esqueci minha senha** — recebe um código no e-mail (só para contas existentes) e define uma nova senha.

Um novo código só pode ser pedido a cada 3 minutos (regra do app).

**Authentication → Sign In / Providers → Email**

- *Enable Email provider*: ligado (cobre código e senha)
- *Email OTP Length*: `6`
- *Email OTP Expiration*: `900` (15 min)
- *Minimum password length*: `8` (o app também exige letras e números)
- *Secure password change*: desligado (a troca de senha já exige código ou sessão recente)

**Authentication → Rate Limits** — se houver a opção de intervalo mínimo entre e-mails por usuário, use `180` segundos, para que a espera de 3 minutos valha também no servidor.

**Authentication → Emails → Templates → Magic Link** e **Confirm signup** — os dois precisam conter o código (`{{ .Token }}`), não só o link. Sugestão:

- Assunto: `Seu código de verificação — PlantãoCheck`
- Corpo:

```html
<h2>PlantãoCheck</h2>
<p>Use o código abaixo para continuar:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;font-family:monospace">{{ .Token }}</p>
<p>O código expira em 15 minutos. Se você não pediu este código, ignore esta mensagem — sua senha continua a mesma.</p>
```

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

## 3. Migração 003 — senha, cargo e fim do login com Google

1. No **SQL Editor**, execute [`supabase/migrations/003_senha_sem_google_cargo.sql`](../supabase/migrations/003_senha_sem_google_cargo.sql). Ela volta a exigir `.gov.br` para qualquer cadastro, impede contas fora da regra de acessar dados e cria o campo `cargo` no perfil.
2. Em **Authentication → Sign In / Providers → Google**, **desligue** o provedor.
3. No Google Cloud Console, exclua o cliente OAuth criado para o PlantãoCheck (opcional).

Usuários que já entravam pelo código passam a criar uma senha no próximo acesso.

## 4. URLs permitidas

**Authentication → URL Configuration**

- *Site URL*: `https://gabriel-mvl.github.io/plantao-check/`
- *Redirect URLs*: `https://gabriel-mvl.github.io/plantao-check/index.html` (usado só por links em e-mails; o acesso funciona por código e senha)

## 5. Desativar o fluxo antigo

O login antigo gerava o código no navegador e enviava pelo Cloudflare Worker `plantaocheck-email`. Ele não é mais usado:

1. Desative/exclua o Worker no painel da Cloudflare (ele aceita pedidos de qualquer origem para enviar e-mails a endereços `.gov.br`).
2. Revogue a chave de API do Brevo usada pelo Worker (`BREVO_API_KEY`).

## 6. Dados antigos

Até esta versão o RLS estava desligado e a chave pública permitia ler e alterar todas as linhas de `plantoes`, `ocorrencias` e `checklists_custom`. Avalie se houve acesso indevido (logs em **Logs → API**) e, se necessário, trate como incidente de dados pessoais (LGPD). As linhas existentes continuam vinculadas ao e-mail do usuário e voltam a aparecer no histórico quando ele entra com o mesmo e-mail.
