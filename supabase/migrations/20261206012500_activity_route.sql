-- Trajeto da atividade (GPS simplificado), em [[lat, lon], ...]. Preenchido pelo garmin-webhook (Activity Details).
alter table public.activities add column if not exists route jsonb;
