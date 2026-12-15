-- Recordes pessoais: melhores trechos (1K, 5K, 10K, 21K, 42K) de cada corrida.
-- Formato: {"src": "fit"|"samples"|"laps"|"none", "e": {"5000": {"s": 1361.2, "from": 7400, "to": 12400}, ...}}
-- Gravada pelo app ao salvar corridas do Saúde/Health Connect (amostras). Garmin e Polar: o app calcula do .FIT e guarda no aparelho.
alter table public.activities add column if not exists best_efforts jsonb;
