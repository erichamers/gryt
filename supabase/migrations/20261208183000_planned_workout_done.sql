-- Treino agendado marcado como feito à mão (quando o relógio não registrou a corrida).
alter table public.planned_workouts add column if not exists done_at timestamptz;
