-- De onde veio cada conta, em grupos grandes:
--   instagram  = clicou em gryt.com.br/app (ou /story, /reel, /dm) dentro do Instagram
--   treinador  = é aluno ligado a um treinador (convite) e não veio de outro link
--   site/link  = clicou em gryt.com.br/app fora do Instagram (e-mail, WhatsApp, site...)
--   sem link   = não passou pelo link: achou na loja ou alguém indicou de boca
select
  case
    when uo.origin in ('instagram','bio','story','reel','dm','ig','ig-sem-canal') then 'instagram'
    when cl.student_id is not null then 'treinador'
    when uo.origin is not null then 'site/link'
    else 'sem link'
  end grupo,
  count(*) contas
from auth.users u
left join public.user_origins uo on uo.user_id = u.id
left join public.coach_links cl on cl.student_id = u.id
where u.created_at >= '2026-12-18 12:10+00'  -- antes disso não havia rastreio
group by 1 order by 2 desc;

-- Cliques no link por dia e canal.
select (created_at at time zone 'America/Sao_Paulo')::date dia, origin canal, os, count(*) cliques
from public.link_clicks group by 1, 2, 3 order by 1 desc, 4 desc;
