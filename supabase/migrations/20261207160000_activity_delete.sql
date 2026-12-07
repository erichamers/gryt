-- Excluir corrida no app: a exclusão vale para sempre.
-- A Garmin pode reenviar a mesma atividade (detalhes, arquivo, reenvio de push); o "túmulo" impede que ela volte.
create table if not exists public.activity_tombstones (
  source text not null,
  source_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  deleted_at timestamptz not null default now(),
  primary key (source, source_id)
);
alter table public.activity_tombstones enable row level security; -- só o service role (webhook) lê

create or replace function public.activities_tombstone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.activity_tombstones (source, source_id, user_id)
  values (old.source, old.source_id, old.user_id)
  on conflict (source, source_id) do nothing;
  return old;
end $$;

drop trigger if exists activities_tombstone on public.activities;
create trigger activities_tombstone after delete on public.activities
  for each row execute function public.activities_tombstone();

-- O dono pode apagar o próprio arquivo .FIT.
drop policy if exists "activity-files: dono apaga" on storage.objects;
create policy "activity-files: dono apaga" on storage.objects for delete
  using (bucket_id = 'activity-files' and (storage.foldername(name))[1] = auth.uid()::text);
