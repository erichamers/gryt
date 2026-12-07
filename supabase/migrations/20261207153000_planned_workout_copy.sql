-- Treino agendado vira cópia independente do treino da biblioteca:
-- o agendamento guarda o próprio nome e as próprias etapas. Editar o agendado não mexe na biblioteca,
-- e excluir o treino da biblioteca não apaga os dias já agendados.
-- Pode ser rodado mais de uma vez sem erro (também serve colado direto no SQL Editor).

alter table public.planned_workouts add column if not exists name text;
alter table public.planned_workouts add column if not exists steps jsonb;
alter table public.planned_workouts add column if not exists updated_at timestamptz not null default now();

-- Copia nome e etapas dos agendamentos que já existem.
update public.planned_workouts p
   set name = w.name, steps = w.steps
  from public.workouts w
 where p.workout_id = w.id and (p.name is null or p.steps is null);

delete from public.planned_workouts where name is null or steps is null;

alter table public.planned_workouts alter column name set not null;
alter table public.planned_workouts alter column steps set not null;
alter table public.planned_workouts drop constraint if exists planned_workouts_name_check;
alter table public.planned_workouts add constraint planned_workouts_name_check check (char_length(name) between 1 and 80);
alter table public.planned_workouts drop constraint if exists planned_workouts_steps_check;
alter table public.planned_workouts add constraint planned_workouts_steps_check check (jsonb_typeof(steps) = 'array');

-- workout_id passa a ser só a origem (o treino da biblioteca de onde veio a cópia).
alter table public.planned_workouts alter column workout_id drop not null;
alter table public.planned_workouts drop constraint if exists planned_workouts_workout_id_fkey;
alter table public.planned_workouts add constraint planned_workouts_workout_id_fkey
  foreign key (workout_id) references public.workouts(id) on delete set null;

drop policy if exists "planned_workouts: dono" on public.planned_workouts;
create policy "planned_workouts: dono" on public.planned_workouts
  for all using (auth.uid() = user_id) with check (
    auth.uid() = user_id
    and (workout_id is null or exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = auth.uid()))
  );
