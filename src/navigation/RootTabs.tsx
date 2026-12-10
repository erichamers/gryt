import { View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { RootTabParamList } from './types';
import { colors, typography } from '../core/theme';
import { useFeature } from '../core/config/features';
import ProfileStack from './ProfileStack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  EnduranceCalendarStack,
  EnduranceTodayStack,
  EnduranceWorkoutsStack,
  UndoToastHost,
  StudentCard,
} from '../modules/endurance';
import { InviteLinkHandler, makeCoachStack } from '../modules/coach';
import { ActiveSessionBanner } from '../modules/strength';
import ShareIntentHandler from './ShareIntentHandler';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const TAB_ICONS: Record<keyof RootTabParamList, [IconName, IconName]> = {
  TodayTab: ['home', 'home-outline'],
  CalendarTab: ['calendar', 'calendar-outline'],
  PlannerTab: ['list', 'list-outline'],
  StudentsTab: ['people', 'people-outline'],
  ProfileTab: ['person', 'person-outline'],
};

const Tab = createBottomTabNavigator<RootTabParamList>();

const TAB_ROOTS = new Set(['Today', 'Calendar', 'WorkoutLibrary', 'Students', 'Profile']);

// Aba Alunos (treinador): lista com o card de cada aluno vindo da corrida.
const CoachStack = makeCoachStack(StudentCard);
const isTabRoot = (name: string | undefined) => name === undefined || TAB_ROOTS.has(name);

export default function RootTabs() {
  const insets = useSafeAreaInsets();
  const strength = useFeature('strength');
  const coach = useFeature('coach');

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
            // Barra de abas só na raiz de cada aba; telas empilhadas (corrida, montador...) ocupam a tela toda,
            // como as telas de força, que abrem por cima das abas.
            display: isTabRoot(getFocusedRouteNameFromRoute(route)) ? 'flex' : 'none',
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
      >
        <Tab.Screen name="TodayTab" component={EnduranceTodayStack} options={{ tabBarLabel: 'Home' }} />
        <Tab.Screen name="CalendarTab" component={EnduranceCalendarStack} options={{ tabBarLabel: 'Calendário' }} />
        <Tab.Screen name="PlannerTab" component={EnduranceWorkoutsStack} options={{ tabBarLabel: 'Treinos' }} />
        {coach && <Tab.Screen name="StudentsTab" component={CoachStack} options={{ tabBarLabel: 'Alunos' }} />}
        <Tab.Screen name="ProfileTab" component={ProfileStack} options={{ tabBarLabel: 'Perfil' }} />
      </Tab.Navigator>
      {strength && <ActiveSessionBanner bottom={insets.bottom + 49 + 10} />}
      <UndoToastHost bottom={insets.bottom + 49 + 12} />
      <ShareIntentHandler />
      <InviteLinkHandler />
    </View>
  );
}
