import { NavigatorScreenParams } from '@react-navigation/native';
import type { EnduranceStackParamList } from '../modules/endurance';
import type { HomeStackParamList, WorkoutsStackParamList, HistoryStackParamList } from '../modules/strength';

// Abas raiz do app. As da musculação só aparecem com FEATURES.strength ligado.
export type RootTabParamList = {
  TodayTab: NavigatorScreenParams<EnduranceStackParamList>;
  CalendarTab: NavigatorScreenParams<EnduranceStackParamList>;
  PlannerTab: NavigatorScreenParams<EnduranceStackParamList>;
  HomeTab: NavigatorScreenParams<HomeStackParamList>;
  WorkoutsTab: NavigatorScreenParams<WorkoutsStackParamList>;
  HistoryTab: NavigatorScreenParams<HistoryStackParamList>;
  ProfileTab: undefined;
};
