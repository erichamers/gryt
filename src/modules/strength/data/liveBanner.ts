import { Platform } from "react-native";
import type {
  BannerState,
  GrytLiveActivity,
} from "../../../../modules/gryt-live-activity";
import { supabase } from "../../../core/supabase";
import { exerciseById } from "../domain/catalog";
import { formatKg } from "../domain/stats";
import type { ActiveSession } from "./active";

// Banner do treino na tela bloqueada (iPhone: Live Activity; Android: notificação fixa).
// No iPhone o toque do fim do descanso vem do servidor (push para a Live Activity); no Android, de um alarme.

let mod: GrytLiveActivity | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod = require("../../../../modules/gryt-live-activity")
    .default as GrytLiveActivity | null;
} catch {
  mod = null;
}

let pushToken: string | null = null;
mod?.addListener("onPushToken", (e) => {
  pushToken = e.token;
  void sendRestAlert();
});

/** Build com o banner e (no iPhone) Live Activities permitidas. Sem ele, vale a notificação simples. */
export function bannerSupported(): boolean {
  try {
    return !!mod?.isSupported();
  } catch {
    return false;
  }
}

/** Próxima série a fazer: no exercício aberto, senão no primeiro com série pendente. */
function nextSet(s: ActiveSession, currentKey: string | null) {
  const pending = (key: string | null) =>
    s.exercises.find((e) => e.key === key && e.sets.some((x) => !x.done));
  const ex =
    pending(currentKey) ?? s.exercises.find((e) => e.sets.some((x) => !x.done));
  if (!ex) return null;
  const i = ex.sets.findIndex((x) => !x.done);
  const plan = s.plan.find((p) => p.key === ex.key)?.sets[i];
  const kg = ex.sets[i].kg ?? plan?.kg ?? null;
  const reps = ex.sets[i].reps ?? plan?.reps ?? null;
  const kgText = kg ? formatKg(kg) : null;
  const load =
    reps != null && kgText
      ? `${reps} × ${kgText} kg`
      : reps != null
        ? `${reps} reps`
        : kgText
          ? `${kgText} kg`
          : "";
  const short =
    reps != null && kgText
      ? `${reps}×${kgText}`
      : reps != null
        ? `${reps} reps`
        : kgText
          ? `${kgText} kg`
          : "";
  return {
    exercise:
      ex.label && !ex.exerciseId ? ex.label : exerciseById(ex.exerciseId).name,
    setLabel: `SÉRIE ${i + 1} DE ${ex.sets.length}`,
    load,
    short,
  };
}

let last = "";
let alertFor: number | null = null;

/** Mostra o estado da sessão no banner; null encerra. */
export function syncBanner(
  s: ActiveSession | null,
  currentKey: string | null,
): void {
  if (!mod || !bannerSupported()) return;
  const next = s ? nextSet(s, currentKey) : null;
  if (!s || !s.startedAt || !next) {
    if (last) mod.end().catch(() => {});
    last = "";
    void scheduleRestAlert(null, null);
    return;
  }
  const resting = !!s.restEndsAt && s.restEndsAt > Date.now();
  const state: BannerState = {
    phase: resting ? "rest" : "set",
    ...next,
    restStart: resting ? (s.restEndsAt! - s.restTotalS * 1000) / 1000 : null,
    restEnd: resting ? s.restEndsAt! / 1000 : null,
  };
  const json = JSON.stringify(state);
  if (json === last) return;
  last = json;
  mod
    .start(Date.parse(s.startedAt) / 1000, json)
    .catch((e) => console.warn("syncBanner", e));
  void scheduleRestAlert(
    resting ? s.restEndsAt : null,
    resting ? { ...state, phase: "done" } : null,
  );
}

let pending: { endsAt: number | null; state: BannerState | null } | null = null;

/** iPhone: pede ao servidor o push que troca o banner para "DESCANSO ACABOU" com um toque. */
async function scheduleRestAlert(
  endsAt: number | null,
  state: BannerState | null,
) {
  if (Platform.OS !== "ios" || endsAt === alertFor) return;
  alertFor = endsAt;
  pending = { endsAt, state };
  await sendRestAlert();
}

async function sendRestAlert() {
  if (!pending || !pushToken) return;
  const { endsAt, state } = pending;
  pending = null;
  try {
    if (endsAt && state) {
      if (endsAt <= Date.now()) return;
      await supabase.rpc("schedule_rest_alert", {
        p_token: pushToken,
        p_fire_at: new Date(endsAt).toISOString(),
        p_state: state,
        p_sandbox: __DEV__,
      });
    } else {
      await supabase.rpc("cancel_rest_alert", { p_token: pushToken });
    }
  } catch (e) {
    console.warn("sendRestAlert", e);
  }
}
