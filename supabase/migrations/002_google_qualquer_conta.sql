-- ============================================================
-- PlantãoCheck — Migração 002
-- Login com Google liberado para qualquer conta.
-- O login por código (e-mail) continua restrito a .gov.br.
--
-- Execute no SQL Editor do Supabase depois da migração 001.
-- É idempotente: pode ser executado novamente.
-- ============================================================

-- 1. Cadastro: aceita contas Google; para os demais métodos exige .gov.br
create or replace function public.bloquear_email_nao_institucional()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.email_permitido(new.email) then
    return new;
  end if;

  if coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google'
     or coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
     or coalesce(new.raw_user_meta_data ->> 'iss', '') like '%accounts.google.com%' then
    return new;
  end if;

  raise exception 'Acesso por código restrito a e-mails institucionais (.gov.br)'
    using errcode = 'P0001';
end;
$$;

-- 2. Políticas: quem pode entrar é decidido no cadastro (acima);
--    aqui basta garantir que cada usuário acesse só os próprios registros.
drop policy if exists pc_plantoes_dono    on public.plantoes;
drop policy if exists pc_ocorrencias_dono on public.ocorrencias;
drop policy if exists pc_checklists_dono  on public.checklists_custom;
drop policy if exists pc_perfis_dono      on public.perfis;

create policy pc_plantoes_dono on public.plantoes
  for all to authenticated
  using      (public.email_atual() <> '' and user_email = public.email_atual())
  with check (public.email_atual() <> '' and user_email = public.email_atual());

create policy pc_ocorrencias_dono on public.ocorrencias
  for all to authenticated
  using      (public.email_atual() <> '' and user_email = public.email_atual())
  with check (public.email_atual() <> '' and user_email = public.email_atual());

create policy pc_checklists_dono on public.checklists_custom
  for all to authenticated
  using      (public.email_atual() <> '' and user_email = public.email_atual())
  with check (public.email_atual() <> '' and user_email = public.email_atual());

create policy pc_perfis_dono on public.perfis
  for all to authenticated
  using      (user_id = auth.uid())
  with check (user_id = auth.uid() and email = public.email_atual());
