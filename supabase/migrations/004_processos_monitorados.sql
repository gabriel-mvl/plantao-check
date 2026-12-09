-- ============================================================
-- PlantãoCheck — Migração 004
-- Monitoramento de processos: movimentações (DataJud/CNJ) e
-- intimações (DJEN), com alertas no Telegram e resumo automático.
--
-- Execute no SQL Editor do Supabase depois das migrações 001–003.
-- É idempotente: pode ser executado novamente.
-- ============================================================

-- ── Processos cadastrados por cada usuário ──────────────────────
create table if not exists public.processos_monitorados (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  user_email         text not null default public.email_atual(),
  numero             text not null check (numero ~ '^[0-9]{20}$'),   -- número CNJ só com dígitos
  apelido            text check (char_length(apelido) <= 80),
  tribunal           text not null,                                   -- alias do DataJud (ex.: tjsp)
  ativo              boolean not null default true,
  baseline_em        timestamptz,                                     -- 1ª leitura (não gera alerta)
  movimentos_vistos  text[] not null default '{}',
  intimacoes_vistas  text[] not null default '{}',
  resumo_atual       jsonb,                                           -- classe, órgão, últimos movimentos
  ultima_verificacao timestamptz,
  ultimo_erro        text,
  created_at         timestamptz not null default now(),
  unique (user_id, numero)
);
create index if not exists processos_monitorados_fila_idx
  on public.processos_monitorados (ativo, ultima_verificacao nulls first);

-- Limite de 30 processos por usuário
create or replace function public.limitar_processos_por_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.processos_monitorados where user_id = new.user_id) >= 30 then
    raise exception 'Limite de 30 processos monitorados por usuário' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists pc_limitar_processos on public.processos_monitorados;
create trigger pc_limitar_processos before insert on public.processos_monitorados
  for each row execute function public.limitar_processos_por_usuario();

-- ── Vínculo com o Telegram (gravado só pelas funções do servidor) ──
create table if not exists public.telegram_vinculos (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  chat_id       bigint,
  username      text,
  codigo        text unique,
  codigo_expira timestamptz,
  vinculado_em  timestamptz
);

-- ── Alertas gerados (ficam visíveis no app mesmo sem Telegram) ──
create table if not exists public.alertas_processo (
  id          bigserial primary key,
  processo_id uuid not null references public.processos_monitorados(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  tipo        text not null check (tipo in ('movimento', 'intimacao')),
  referencia  text not null,               -- chave do(s) movimento(s) ou id da comunicação
  titulo      text not null,
  detalhes    text,
  resumo      text,                        -- resumo em linguagem simples (IA)
  link        text,
  enviado_telegram boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (processo_id, tipo, referencia)
);
create index if not exists alertas_processo_user_idx on public.alertas_processo (user_id, created_at desc);

-- ── RLS ─────────────────────────────────────────────────────────
alter table public.processos_monitorados enable row level security;
alter table public.telegram_vinculos     enable row level security;
alter table public.alertas_processo      enable row level security;

drop policy if exists pc_processos_dono on public.processos_monitorados;
create policy pc_processos_dono on public.processos_monitorados
  for all to authenticated
  using      (public.email_permitido(public.email_atual()) and user_id = auth.uid())
  with check (public.email_permitido(public.email_atual()) and user_id = auth.uid());

-- O usuário vê e pode apagar o próprio vínculo; criar/alterar é feito pelo servidor
drop policy if exists pc_telegram_ver on public.telegram_vinculos;
create policy pc_telegram_ver on public.telegram_vinculos
  for select to authenticated using (user_id = auth.uid());
drop policy if exists pc_telegram_apagar on public.telegram_vinculos;
create policy pc_telegram_apagar on public.telegram_vinculos
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists pc_alertas_ver on public.alertas_processo;
create policy pc_alertas_ver on public.alertas_processo
  for select to authenticated using (user_id = auth.uid());
drop policy if exists pc_alertas_apagar on public.alertas_processo;
create policy pc_alertas_apagar on public.alertas_processo
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.processos_monitorados, public.telegram_vinculos, public.alertas_processo from anon;
grant select, insert, update, delete on public.processos_monitorados to authenticated;
grant select, delete on public.telegram_vinculos, public.alertas_processo to authenticated;
