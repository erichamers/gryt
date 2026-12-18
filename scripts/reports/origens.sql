-- Cliques no gryt.com.br/app por canal e dia (link_clicks) e contas ligadas a cada canal (user_origins).
select (created_at at time zone 'America/Sao_Paulo')::date dia, origin canal, os, count(*) cliques
from public.link_clicks group by 1, 2, 3 order by 1 desc, 4 desc;

select uo.origin canal, count(*) contas
from public.user_origins uo group by 1 order by 2 desc;
-- Contas novas sem canal = entraram sem passar pelo link (loja, amigo, outra rede) ou o IP não casou.
