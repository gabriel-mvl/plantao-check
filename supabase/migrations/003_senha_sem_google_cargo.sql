-- ============================================================
-- PlantãoCheck — Migração 003
-- Acesso somente com e-mail institucional (.gov.br) e senha.
-- Login com Google removido. Perfil com cargo, vinculado ao e-mail.
--
-- Execute no SQL Editor do Supabase depois das migrações 001 e 002.
-- É idempotente: pode ser executado novamente.
-- ============================================================

-- 1. Cadastro: somente e-mails .gov.br (qualquer método)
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

-- 2. Dados: além de ser o dono do registro, o usuário precisa ter e-mail .gov.br
drop policy if exists pc_plantoes_dono    on public.plantoes;
drop policy if exists pc_ocorrencias_dono on public.ocorrencias;
drop policy if exists pc_checklists_dono  on public.checklists_custom;
drop policy if exists pc_perfis_dono      on public.perfis;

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

-- 3. Perfil: cargo e um perfil por e-mail
alter table public.perfis add column if not exists cargo text;
create unique index if not exists perfis_email_unico on public.perfis (email);

-- 4. (Opcional) Contas criadas pelo Google com e-mail fora do .gov.br.
--    Elas já não conseguem acessar os dados (regra acima). Para listá-las:
--      select id, email, created_at from auth.users where not public.email_permitido(email);
--    Para apagá-las definitivamente (irreversível; o perfil vinculado também é apagado):
--      delete from auth.users where not public.email_permitido(email);
