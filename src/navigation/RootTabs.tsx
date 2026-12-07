import { useState } from 'react';
import { View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { RootTabParamList } from './types';
import { colors, typography } from '../core/theme';
import { FEATURES } from '../core/config/features';
import ProfileStack from './ProfileStack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  EnduranceCalendarStack,
  EnduranceTodayStack,
  EnduranceWorkoutsStack,
  UndoToastHost,
} from '../modules/endurance';
import { HomeStack, WorkoutsStack, HistoryStack, ActiveWorkoutBanner } from '../modules/strength';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const TAB_ICONS: Record<keyof RootTabParamList, [IconName, IconName]> = {
  TodayTab: ['home', 'home-outline'],
  CalendarTab: ['calendar', 'calendar-outline'],
  PlannerTab: ['list', 'list-outline'],
  HomeTab: ['home', 'home-outline'],
  WorkoutsTab: ['barbell', 'barbell-outline'],
  HistoryTab: ['time', 'time-outline'],
  ProfileTab: ['person', 'person-outline'],
};

const Tab = createBottomTabNavigator<RootTabParamList>();

export default function RootTabs() {
  const [currentScreen, setCurrentScreen] = useState('');
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textSubtle,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopWidth: 0.5,
            borderTopColor: colors.border,
          },
          tabBarLabelStyle: {
            ...(typography.tiny as object),
            marginTop: -2,
          },
          tabBarIcon: ({ focused, color }) => {
            const [active, inactive] = TAB_ICONS[route.name];
            return <Ionicons name={focused ? active : inactive} size={24} color={color} />;
          },
        })}
        screenListeners={{
          state: (e) => {
            // usado só pelo banner de treino ativo da musculação
            const state = e.data.state;
            const route = state.routes[state.index];
            const stackState = route.state;
            const screenName = stackState ? (stackState.routes[stackState.index ?? 0]?.name ?? '') : '';
            setCurrentScreen(screenName);
          },
        }}
      >
        <Tab.Screen name="TodayTab" component={EnduranceTodayStack} options={{ tabBarLabel: 'Home' }} />
        <Tab.Screen name="CalendarTab" component={EnduranceCalendarStack} options={{ tabBarLabel: 'Calendário' }} />
        <Tab.Screen name="PlannerTab" component={EnduranceWorkoutsStack} options={{ tabBarLabel: 'Treinos' }} />
        {FEATURES.strength && (
          <>
            <Tab.Screen name="HomeTab" component={HomeStack} options={{ tabBarLabel: 'Início' }} />
            <Tab.Screen name="WorkoutsTab" component={WorkoutsStack} options={{ tabBarLabel: 'Treinos' }} />
            <Tab.Screen name="HistoryTab" component={HistoryStack} options={{ tabBarLabel: 'Histórico' }} />
          </>
        )}
        <Tab.Screen name="ProfileTab" component={ProfileStack} options={{ tabBarLabel: 'Perfil' }} />
      </Tab.Navigator>
      {FEATURES.strength && currentScreen !== 'Workout' && <ActiveWorkoutBanner />}
      <UndoToastHost bottom={insets.bottom + 49 + 12} />
    </View>
  );
}
