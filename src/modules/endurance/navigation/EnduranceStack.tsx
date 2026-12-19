import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { EnduranceStackParamList } from './types';
import TodayScreen from '../screens/TodayScreen';
import CalendarScreen from '../screens/CalendarScreen';
import ActivityDetailScreen from '../screens/ActivityDetailScreen';
import ActivityShareScreen from '../screens/ActivityShareScreen';
import ActivityAdvancedScreen from '../screens/ActivityAdvancedScreen';
import WorkoutBuilderScreen from '../screens/WorkoutBuilderScreen';
import WorkoutLibraryScreen from '../screens/WorkoutLibraryScreen';
import ImportScreen from '../screens/ImportScreen';
import ImportReviewScreen from '../screens/ImportReviewScreen';
import ImportRunScreen from '../screens/ImportRunScreen';
import PlansScreen from '../screens/PlansScreen';
import PlanScreen from '../screens/PlanScreen';
import PlanWorkoutScreen from '../screens/PlanWorkoutScreen';
import { colors } from '../../../core/theme';

const Stack = createNativeStackNavigator<EnduranceStackParamList>();
const screenOptions = {
  headerShown: false,
  // Getter: o fundo acompanha a troca de tema sem recarregar.
  contentStyle: { get backgroundColor() { return colors.background; } },
};

// Aba Home: resumo do dia e da semana.
export function EnduranceTodayStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Today" component={TodayScreen} />
      <Stack.Screen name="ActivityDetail" component={ActivityDetailScreen} />
      <Stack.Screen name="ActivityAdvanced" component={ActivityAdvancedScreen} />
      <Stack.Screen
        name="ActivityShare"
        component={ActivityShareScreen}
        options={{ presentation: 'fullScreenModal' }}
      />
      <Stack.Screen name="WorkoutBuilder" component={WorkoutBuilderScreen} />
    </Stack.Navigator>
  );
}

// Aba Calendário.
export function EnduranceCalendarStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Calendar" component={CalendarScreen} />
      <Stack.Screen name="ActivityDetail" component={ActivityDetailScreen} />
      <Stack.Screen name="ActivityAdvanced" component={ActivityAdvancedScreen} />
      <Stack.Screen
        name="ActivityShare"
        component={ActivityShareScreen}
        options={{ presentation: 'fullScreenModal' }}
      />
      <Stack.Screen name="WorkoutBuilder" component={WorkoutBuilderScreen} />
    </Stack.Navigator>
  );
}

// Aba Treinos: biblioteca de treinos estruturados.
export function EnduranceWorkoutsStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="WorkoutLibrary" component={WorkoutLibraryScreen} />
      <Stack.Screen name="WorkoutBuilder" component={WorkoutBuilderScreen} />
      <Stack.Screen name="Import" component={ImportScreen} />
      <Stack.Screen name="ImportReview" component={ImportReviewScreen} />
      <Stack.Screen name="ImportRun" component={ImportRunScreen} />
      {/* Corrida importada por print abre aqui depois de salvar. */}
      <Stack.Screen name="ActivityDetail" component={ActivityDetailScreen} />
      <Stack.Screen name="ActivityAdvanced" component={ActivityAdvancedScreen} />
      <Stack.Screen
        name="ActivityShare"
        component={ActivityShareScreen}
        options={{ presentation: 'fullScreenModal' }}
      />
      <Stack.Screen name="Plans" component={PlansScreen} />
      <Stack.Screen name="Plan" component={PlanScreen} />
      <Stack.Screen name="PlanWorkout" component={PlanWorkoutScreen} />
    </Stack.Navigator>
  );
}
