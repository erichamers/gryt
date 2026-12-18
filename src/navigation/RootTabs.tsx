import { View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute, useNavigation } from '@react-navigation/native';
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
  ActiveRunBanner,
  FirstStepsHost,
  openFirstSteps,
} from '../modules/endurance';
import { InviteLinkHandler, makeCoachStack } from '../modules/coach';
import { ActiveSessionBanner } from '../modules/strength';
import ShareIntentHandler from './ShareIntentHandler';
import PushHandler from './PushHandler';
import TourHost, { type TourStep } from '../core/tour/TourHost';

// Tour do primeiro acesso: cada passo abre uma aba e destaca um TourTarget dela.
const TOUR_TABS = [
  ['TodayTab', 'Today'],
  ['PlannerTab', 'WorkoutLibrary'],
  ['PlannerTab', 'WorkoutLibrary'],
  ['CalendarTab', 'Calendar'],
  ['ProfileTab', 'Profile'],
] as const;

const TOUR_STEPS: TourStep[] = [
    {
      target: 'home',
      scroll: 'home',
      text: 'Sua carga e sua semana ficam aqui, e logo abaixo o treino do dia. Tudo se enche quando você agenda treinos e corre.',
    },
    {
      target: 'library-add',
      scroll: 'library',
      text: 'Monte treinos de corrida ou de força no +, ou importe de uma mensagem, foto ou PDF. Print de corrida feita em outro app também entra.',
    },
    {
      target: 'library-plans',
      scroll: 'library',
      text: 'Ou escolha um plano pronto, como 0 a 5K ou 5 a 10K: o Gryt agenda todos os treinos no seu calendário.',
    },
    {
      target: 'calendar-add',
      scroll: 'calendar',
      text: 'Toque no + de um dia para agendar um treino e mandar para o relógio. As corridas do relógio aparecem aqui sozinhas.',
    },
    {
      target: 'profile-thresholds',
      scroll: 'profile',
      text: 'Sua FC e seu pace ficam aqui. Com eles o Gryt calcula suas zonas e sua carga. Se não souber, deixe para depois.',
    },
];
// Depois do último passo (Concluir), a folha dos primeiros passos: agendar a primeira corrida e completar o perfil.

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
  const coach = useFeature('coach');
  const navigation = useNavigation<{ navigate: (name: string, params?: object) => void }>();

  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.primaryText,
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
      <ActiveSessionBanner bottom={insets.bottom + 49 + 10} />
      <ActiveRunBanner bottom={insets.bottom + 49 + 10} />
      <UndoToastHost bottom={insets.bottom + 49 + 12} />
      <ShareIntentHandler />
      <PushHandler />
      <InviteLinkHandler />
      <FirstStepsHost />
      <TourHost
        steps={TOUR_STEPS}
        onFinish={() => openFirstSteps('start')}
        onShowStep={(i) => {
          const [tab, screen] = TOUR_TABS[i];
          navigation.navigate('Tabs', { screen: tab, params: tab === 'ProfileTab' ? undefined : { screen } });
        }}
      />
    </View>
  );
}
