-- O job rest-alerts roda a cada 1 segundo e o pg_cron guarda cada execução em cron.job_run_details.
-- Em 5 dias isso chegou a 598 MB (limite do plano grátis: 500 MB). Mantém só a última hora.
select cron.schedule(
  'purge-cron-history',
  '7 * * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '1 hour'$$
);
