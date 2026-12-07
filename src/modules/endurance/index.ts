// API pública do módulo de endurance. O resto do app só importa daqui.
export { EnduranceTodayStack, EnduranceCalendarStack, EnduranceWorkoutsStack } from './navigation/EnduranceStack';
export type { EnduranceStackParamList } from './navigation/types';
export { default as EnduranceProfileSections } from './components/EnduranceProfileSections';
