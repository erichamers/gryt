// API pública do módulo de endurance. O resto do app só importa daqui.
export { EnduranceTodayStack, EnduranceCalendarStack, EnduranceWorkoutsStack } from './navigation/EnduranceStack';
export type { EnduranceStackParamList } from './navigation/types';
export type { SharedImport } from './data/workoutImport';
export { default as EnduranceProfileSections } from './components/EnduranceProfileSections';
export { default as DeletedActivitiesScreen } from './screens/DeletedActivitiesScreen';
export { default as IntegrationsScreen } from './screens/IntegrationsScreen';
export { default as IntegrationScreen } from './screens/IntegrationScreen';
export type { IntegrationKey } from './data/integrations';
export { default as UndoToastHost } from './components/UndoToastHost';
export { ENDURANCE_STUDENT_SCREENS, ENDURANCE_RUN_SCREENS } from './navigation/rootScreens';
export { default as ActiveRunBanner } from './components/ActiveRunBanner';
export { hasWatchConnection } from './data/polar';
export { default as StudentCard } from './components/StudentCard';
export { default as PersonalRecordScreen } from './screens/PersonalRecordScreen';
export { default as ActivityDetailScreen } from './screens/ActivityDetailScreen';
export { default as ActivityAdvancedScreen } from './screens/ActivityAdvancedScreen';
export { default as ActivityShareScreen } from './screens/ActivityShareScreen';
export type { RecordDistance } from './domain/bestEfforts';
