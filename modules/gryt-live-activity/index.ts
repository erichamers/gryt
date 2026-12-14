import { requireOptionalNativeModule } from "expo-modules-core";

// Banner do treino de força: Live Activity (tela bloqueada e Dynamic Island) no iPhone,
// notificação fixa no Android. Opcional: null em builds sem ele.
export type BannerState = {
  /** rest = descansando; done = descanso acabou; set = fazendo a série. */
  phase: "rest" | "done" | "set";
  exercise: string;
  /** "SÉRIE 3 DE 4" */
  setLabel: string;
  /** "10 × 60 kg" */
  load: string;
  /** "10×60" */
  short: string;
  /** Segundos desde 1970. */
  restStart: number | null;
  restEnd: number | null;
};

export type GrytLiveActivity = {
  isSupported(): boolean;
  /** Começa ou atualiza o banner do treino que começou em workoutStart (segundos desde 1970). */
  start(workoutStart: number, json: string): Promise<void>;
  update(json: string): Promise<void>;
  end(): Promise<void>;
  addListener(
    event: "onPushToken",
    cb: (e: { token: string }) => void,
  ): { remove(): void };
};

export default requireOptionalNativeModule<GrytLiveActivity>(
  "GrytLiveActivity",
);
