-- ============================================================
-- PlantãoCheck — Migração 005
-- Agenda a verificação automática dos processos a cada 10 minutos.
-- Cada execução verifica alguns processos; cada processo é revisto
-- em média a cada 4 horas (ajustável na função, MONITOR_INTERVALO_H).
--
-- ANTES de executar:
--   1. Publique a função monitorar-processos (docs/MONITORAMENTO-PROCESSOS.md).
--   2. Guarde o segredo do agendamento no Vault, trocando o valor abaixo
--      pelo MESMO valor do secret CRON_SECRET da função:
--        select vault.create_secret('COLE_AQUI_O_CRON_SECRET', 'pc_cron_secret');
-- ============================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- remove o agendamento anterior, se existir
select cron.unschedule(jobid) from cron.job where jobname = 'pc-monitorar-processos';

select cron.schedule(
  'pc-monitorar-processos',
  '*/10 * * * *',
  $$
  select net.http_post(
    url     := 'https://chnrhbuwlmwcfkpukery.supabase.co/functions/v1/monitorar-processos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-region', 'sa-east-1',   -- roda em São Paulo (o DJEN bloqueia acessos de fora do Brasil)
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'pc_cron_secret')
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  $$
);

-- Para pausar:   select cron.unschedule('pc-monitorar-processos');
-- Para conferir: select * from cron.job_run_details order by start_time desc limit 20;
