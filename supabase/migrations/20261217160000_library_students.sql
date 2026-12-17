-- Biblioteca do treinador separada em "Meus" e "Alunos": treinos montados ou importados para um aluno
-- ficam marcados com for_students. Quem não é treinador nunca marca nada.
alter table public.workouts add column if not exists for_students boolean not null default false;
alter table public.strength_workouts add column if not exists for_students boolean not null default false;
