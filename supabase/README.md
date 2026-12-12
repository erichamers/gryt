# Backend do Gryt (Supabase)

Integração com a Garmin (nível Starter do Connect Developer Program): banco, Edge Functions e configuração.

## O que tem aqui

- `migrations/20261205215900_athlete_profiles.sql`: perfil do atleta (pode ser colado no SQL Editor; é idempotente).
- `migrations/20261205233000_athlete_zone_methods.sql`: metodologia das zonas de FC e pace no perfil (idempotente).
- `migrations/20261205220000_garmin_endurance.sql`: tabelas `garmin_connections`, `garmin_tokens`, `garmin_oauth_states`, `activities`, `garmin_workout_exports` e o bucket privado `activity-files` (arquivos .FIT). Tokens e estado de OAuth não têm policy: só as funções (service role) acessam.
- `functions/garmin-auth-start`: app logado pede a URL de autorização da Garmin (OAuth2 PKCE).
- `functions/garmin-auth-callback`: a Garmin redireciona para cá; troca o code por tokens, salva a conexão e volta para o app em `com.erichamers.gryt://garmin?status=ok|error`.
- `functions/garmin-webhook`: recebe o push da Garmin (atividades, detalhes com laps, arquivos .FIT, desconexões, mudança de permissões).
- `functions/garmin-disconnect`: desconecta (avisa a Garmin, como os termos exigem) e, com `delete_data: true`, apaga as atividades da Garmin.
- `functions/garmin-push-workout`: envia um treino do Gryt para a Garmin e agenda no calendário. Alvos em % (FC máx., FC de limiar, pace de limiar) viram valores absolutos com o perfil do atleta.

O formato do treino do Gryt está em `functions/_shared/workout.ts`.

## Pendências quando a Garmin aprovar o Starter

1. Conferir os endpoints e campos da Training API V2 e da Activity API contra as specs do portal (marcado com "Validar" no código).
2. Testar o alvo de pace no relógio (há relatos de apps em que ele se perde).

## Deploy

Pré-requisito: [Supabase CLI](https://supabase.com/docs/guides/cli) e login (`supabase login`).

```bash
supabase link --project-ref vueoehpextmueaxzeznh
supabase db push

supabase secrets set \
  GARMIN_CLIENT_ID=... \
  GARMIN_CLIENT_SECRET=... \
  GARMIN_REDIRECT_URI=https://vueoehpextmueaxzeznh.supabase.co/functions/v1/garmin-auth-callback \
  GARMIN_WEBHOOK_TOKEN=$(openssl rand -hex 24)

supabase functions deploy garmin-auth-start garmin-auth-callback garmin-webhook garmin-disconnect garmin-push-workout
```

## Portal da Garmin (depois da aprovação)

- Redirect URL do OAuth: `https://vueoehpextmueaxzeznh.supabase.co/functions/v1/garmin-auth-callback`
- Endpoints de push (Activity API: Activities, Activity Details, Activity Files; Common: Deregistrations, User Permissions Change), todos apontando para:
  `https://vueoehpextmueaxzeznh.supabase.co/functions/v1/garmin-webhook/<GARMIN_WEBHOOK_TOKEN>` (token no caminho; a Garmin não repassa `?token=`)
- Training API: habilitar Workout Import e Schedule.

## Backfill (histórico)

`garmin-backfill` pede à Garmin atividades passadas (`/wellness-api/rest/backfill/*`), protegida pelo token do webhook.
Testado em 2026-12-06 no nível Starter: a Garmin responde **412 "required HISTORICAL_DATA_EXPORT"**, ou seja, o Starter
não tem histórico. A função fica guardada para o caso de a Garmin liberar essa permissão no futuro; hoje não faz nada útil.
Limite de taxa observado: 100 chamadas por minuto por app (429 acima disso).

## Trocar o token do webhook

```
T=$(openssl rand -hex 32) && npx supabase@latest secrets set GARMIN_WEBHOOK_TOKEN=$T --project-ref vueoehpextmueaxzeznh --yes >/dev/null \
  && printf %s "https://vueoehpextmueaxzeznh.supabase.co/functions/v1/garmin-webhook/$T" | pbcopy; unset T
```
Depois, colar a URL nova nos 5 endpoints do portal (Endpoint Configuration). Pushes que tomarem 403 nesse meio-tempo são reenviados pela Garmin.

## Importar treinos com IA (`functions/import-workouts`)

- Recebe texto livre (WhatsApp, planilha) e devolve rascunhos de treinos estruturados; nada é salvo na função.
- Modelo barato de propósito: Claude Haiku 5.5 (troca com o secret `IMPORT_MODEL`, ex.: `claude-sonnet-5-5`).
- Só o texto escolhido pelo atleta vai para a IA. O texto não é guardado; `ai_imports` registra tokens e quantidade (limite de 30 por dia por usuário e custo real).
- Deploy: rodar `migrations/20261209130000_ai_imports.sql`, `supabase secrets set ANTHROPIC_API_KEY=...` e `supabase functions deploy import-workouts`.

## Polar (AccessLink v3)

- Cliente criado em admin.polaraccesslink.com (conta Polar Flow contato@gryt.com.br). Callback: `https://vueoehpextmueaxzeznh.supabase.co/functions/v1/polar-auth-callback`.
- Secrets: `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET`.
- Tabelas: `migrations/20261212160000_polar.sql`.
- Funções: `polar-auth-start`, `polar-auth-callback`, `polar-webhook`, `polar-disconnect`, `polar-admin`.
- Webhook (um por cliente): `POST /functions/v1/polar-admin` com `Authorization: Bearer <secret key (sb_secret_...)>`, que é o SUPABASE_SERVICE_ROLE_KEY dentro das funções, e `{"action":"create-webhook"}`. A chave de assinatura fica em `polar_settings` (a Polar só mostra na criação). `{"action":"status"}` mostra o webhook atual.
- Só chegam treinos enviados depois de conectar. O token não tem refresh (~1 ano); vencido, o card mostra "Reconectar Polar".
