import { NavigatorScreenParams } from '@react-navigation/native';
import type { EnduranceStackParamList } from '../modules/endurance';

// Abas raiz do app. As telas de força ficam na pilha raiz (RootStack), por cima das abas.
export type RootTabParamList = {
  TodayTab: NavigatorScreenParams<EnduranceStackParamList>;
  CalendarTab: NavigatorScreenParams<EnduranceStackParamList>;
  PlannerTab: NavigatorScreenParams<EnduranceStackParamList>;
  StudentsTab: undefined;
  ProfileTab: undefined;
};
