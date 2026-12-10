import { requireOptionalNativeModule } from 'expo-modules-core';

// Módulo nativo do Gryt para o WorkoutKit (agendar treinos no app Treino do Apple Watch).
// Opcional: null em builds sem ele e no Android.
export type GrytWorkoutKit = {
  isSupported(): boolean;
  authorizationState(): Promise<string>;
  requestAuthorization(): Promise<string>;
  schedule(json: string): Promise<void>;
  remove(id: string): Promise<void>;
  removeAll(): Promise<void>;
  scheduledIds(): Promise<string[]>;
};

export default requireOptionalNativeModule<GrytWorkoutKit>('GrytWorkoutKit');
