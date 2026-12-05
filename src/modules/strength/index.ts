// API pública do módulo de musculação. O resto do app só importa daqui.
// Módulo congelado: escondido na V1 (ver FEATURES em src/core/config/features.ts).
export { default as HomeStack } from './navigation/HomeStack';
export { default as WorkoutsStack } from './navigation/WorkoutsStack';
export { default as HistoryStack } from './navigation/HistoryStack';
export { default as ActiveWorkoutBanner } from './components/ActiveWorkoutBanner';
export { syncFromSupabase as pullStrengthData, syncToSupabase as pushStrengthData } from './lib/sync';
export type { HomeStackParamList, WorkoutsStackParamList, HistoryStackParamList } from './navigation/types';
