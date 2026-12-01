-- ============================================================
-- PlantãoCheck — Migração 001
-- Supabase Auth + Row Level Security + perfil (lotação)
--
-- Execute no SQL Editor do Supabase (uma vez). É idempotente:
-- pode ser executado novamente sem efeitos colaterais.
--
-- O que este script faz:
--   1. Define quais e-mails podem usar o app (somente .gov.br)
--      e bloqueia o cadastro de qualquer outro e-mail no servidor,
--      inclusive via login com Google.
--   2. Liga o RLS em todas as tabelas: cada usuário só lê e grava
--      os próprios registros. A chave pública deixa de dar acesso
--      aos dados de outras pessoas.
--   3. Cria a tabela `perfis` com o departamento e a unidade de
--      trabalho de cada usuário.
-- ============================================================

-- ── 1. REGRA DE E-MAIL ────────────────────────────────────────
-- Para mudar a regra de acesso, altere apenas esta função.
create or replace function public.email_permitido(e text)
returns boolean
language sql
immutable
as $$
  select coalesce(lower(e), '') ~ '^[^@[:space:]]+@([a-z0-9-]+\.)*gov\.br$';
$$;

-- E-mail do usuário autenticado (extraído do JWT, em minúsculas)
create or replace function public.email_atual()
returns text
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

-- Bloqueia, no servidor, a criação (ou troca de e-mail) de usuários fora da regra.
create or replace function public.bloquear_email_nao_institucional()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.email_permitido(new.email) then
    raise exception 'Acesso restrito a e-mails institucionais (.gov.br)'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists pc_bloquear_email_nao_institucional on auth.users;
create trigger pc_bloquear_email_nao_institucional
  before insert or update of email on auth.users
  for each row execute function public.bloquear_email_nao_institucional();

-- ── 2. TABELAS EXISTENTES ─────────────────────────────────────
create table if not exists public.plantoes (
  id uuid primary key default gen_random_uuid(),
  user_email text not null,
  data date not null,
  turno text not null,
  delegacia text not null,
  delegado text not null,
  status text default 'aberto',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.ocorrencias (
  id uuid primary key default gen_random_uuid(),
  plantao_id uuid references public.plantoes(id) on delete cascade,
  user_email text not null,
  tipo_id text not null,
  tipo_nome text not null,
  num_bo text,
  palavras_chave text,
  triage jsonb,
  check_state jsonb default '{}',
  observacoes text,
  status text default 'andamento',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.checklists_custom (
  id uuid primary key default gen_random_uuid(),
  user_email text not null,
  nome text not null,
  icone text default 'clipboard-list',
  sections jsonb not null default '[]',
  created_at timestamptz default now()
);

-- O dono do registro passa a ser definido pelo servidor, não pelo navegador
alter table public.plantoes          alter column user_email set default public.email_atual();
alter table public.ocorrencias       alter column user_email set default public.email_atual();
alter table public.checklists_custom alter column user_email set default public.email_atual();

create index if not exists ocorrencias_user_email_idx on public.ocorrencias (user_email, created_at desc);
create index if not exists checklists_custom_user_email_idx on public.checklists_custom (user_email);

-- ── 3. PERFIL / LOTAÇÃO ───────────────────────────────────────
create table if not exists public.perfis (
  user_id      uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email        text not null default public.email_atual(),
  nome         text,
  departamento text not null,
  unidade_nome text not null,
  unidade_div  text,
  unidade_mun  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ── 4. RLS ────────────────────────────────────────────────────
alter table public.plantoes          enable row level security;
alter table public.ocorrencias       enable row level security;
alter table public.checklists_custom enable row level security;
alter table public.perfis            enable row level security;

-- Remove políticas antigas (se existirem)
drop policy if exists "users_own_plantoes"    on public.plantoes;
drop policy if exists "users_own_ocorrencias" on public.ocorrencias;
drop policy if exists "users_own_checklists"  on public.checklists_custom;
drop policy if exists pc_plantoes_dono        on public.plantoes;
drop policy if exists pc_ocorrencias_dono     on public.ocorrencias;
drop policy if exists pc_checklists_dono      on public.checklists_custom;
drop policy if exists pc_perfis_dono          on public.perfis;

create policy pc_plantoes_dono on public.plantoes
  for all to authenticated
  using      (public.email_permitido(public.email_atual()) and user_email = public.email_atual())
  with check (public.email_permitido(public.email_atual()) and user_email = public.email_atual());

create policy pc_ocorrencias_dono on public.ocorrencias
  for all to authenticated
  using      (public.email_permitido(public.email_atual()) and user_email = public.email_atual())
  with check (public.email_permitido(public.email_atual()) and user_email = public.email_atual());

create policy pc_checklists_dono on public.checklists_custom
  for all to authenticated
  using      (public.email_permitido(public.email_atual()) and user_email = public.email_atual())
  with check (public.email_permitido(public.email_atual()) and user_email = public.email_atual());

create policy pc_perfis_dono on public.perfis
  for all to authenticated
  using      (public.email_permitido(public.email_atual()) and user_id = auth.uid())
  with check (public.email_permitido(public.email_atual()) and user_id = auth.uid()
              and email = public.email_atual());

-- Visitantes não autenticados (chave pública sem login) não acessam nada
revoke all on public.plantoes, public.ocorrencias, public.checklists_custom, public.perfis from anon;
grant select, insert, update, delete
  on public.plantoes, public.ocorrencias, public.checklists_custom, public.perfis
  to authenticated;
