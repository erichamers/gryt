-- Admin da lista de espera (gryt.com.br/admin.html)
-- Libera LEITURA da tabela waitlist só para o e-mail do Eric, logado com Google.
-- Cole no Supabase: SQL Editor > New query > Run.

grant select on public.waitlist to authenticated;

drop policy if exists "waitlist_select_admin" on public.waitlist;
create policy "waitlist_select_admin" on public.waitlist
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'erichamers@gmail.com');
