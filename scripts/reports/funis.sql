-- Funis do app (tabela app_events): quantas pessoas chegam a cada passo, nos últimos N dias.
-- Rodar pela Management API do Supabase (read_only). Troque o intervalo em "janela".
with janela as (select now() - interval '7 days' as desde),
ev as (
  select e.* from public.app_events e, janela j where e.created_at >= j.desde
),
passos(funil, ordem, passo, cond) as (values
  ('1 Primeira vez', 1, 'viu boas-vindas do tour', 'tour_welcome'),
  ('1 Primeira vez', 2, 'começou o tour', 'tour_start'),
  ('1 Primeira vez', 3, 'concluiu o tour', 'tour_done'),
  ('2 Conectar relógio', 1, 'abriu uma integração (desconectada)', 'watch_open:false'),
  ('2 Conectar relógio', 2, 'tocou Conectar', 'watch_connect_tap'),
  ('2 Conectar relógio', 3, 'conectou', 'watch_connect_result:true'),
  ('3 Montar corrida', 1, 'abriu montador (novo)', 'builder_open:new'),
  ('3 Montar corrida', 2, 'adicionou etapa', 'builder_add_step'),
  ('3 Montar corrida', 3, 'salvou', 'builder_save'),
  ('4 Agendar', 1, 'abriu folha Agendar', 'schedule_open'),
  ('4 Agendar', 2, 'escolheu dia', 'schedule_pick_day'),
  ('4 Agendar', 3, 'confirmou', 'schedule_confirm'),
  ('4b Dia do calendário', 1, 'abriu + do dia', 'day_picker_open'),
  ('4b Dia do calendário', 2, 'escolheu treino ou novo', 'day_picker_pick|day_picker_new'),
  ('5 Importar', 1, 'abriu Importar', 'import_open'),
  ('5 Importar', 2, 'enviou para a IA', 'import_sent'),
  ('5 Importar', 3, 'IA achou treino', 'import_result:workouts|import_result:done_run'),
  ('5 Importar', 4, 'salvou', 'import_save|import_run_save|builder_save:draft'),
  ('6 Planos prontos', 1, 'abriu um plano', 'plan_open'),
  ('6 Planos prontos', 2, 'tocou Começar', 'plan_start_open'),
  ('6 Planos prontos', 3, 'escolheu os dias', 'plan_start_step2'),
  ('6 Planos prontos', 4, 'agendou o plano', 'plan_start_done'),
  ('7 Musculação', 1, 'abriu montador de força', 'strength_builder_open'),
  ('7 Musculação', 2, 'salvou ou iniciou', 'strength_builder_save|strength_session_start'),
  ('7 Musculação', 3, 'iniciou sessão', 'strength_session_start'),
  ('7 Musculação', 4, 'finalizou sessão', 'strength_session_done'),
  ('8 Treinador', 1, 'abriu convite', 'invite_open'),
  ('8 Treinador', 2, 'aceitou', 'invite_accept'),
  ('9 Compartilhar', 1, 'abriu compartilhar', 'share_open'),
  ('9 Compartilhar', 2, 'compartilhou ou copiou', 'share_tap'),
  ('10 Envio ao relógio', 1, 'envio ao Apple Watch ok', 'watch_send:apple'),
  ('10 Envio ao relógio', 2, 'envio à Garmin ok', 'watch_send:garmin')
),
-- "nome:valor" casa com o primeiro campo relevante do evento (mode/connected/result/target).
tag as (
  select user_id, name,
    name || ':' || coalesce(props->>'mode', props->>'connected', props->>'result', props->>'target', '') as tagged,
    coalesce(props->>'error', 'false') = 'true' as erro
  from ev
)
select p.funil, p.ordem, p.passo,
  count(distinct t.user_id) filter (where not t.erro) as pessoas
from passos p
left join tag t on (
  exists (select 1 from unnest(string_to_array(p.cond, '|')) c
          where c = t.name or c = t.tagged)
)
group by p.funil, p.ordem, p.passo
order by p.funil, p.ordem;

-- Onde as pessoas param: última tela de cada sessão do app (session_id), nos últimos 7 dias.
-- with ult as (
--   select distinct on (session_id) session_id, user_id, screen
--   from public.app_events where created_at >= now() - interval '7 days' and name = 'screen_view'
--   order by session_id, created_at desc)
-- select screen, count(*) as sessoes, count(distinct user_id) as pessoas from ult group by 1 order by 2 desc;
