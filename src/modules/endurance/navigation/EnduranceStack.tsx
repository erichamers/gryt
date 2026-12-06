import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { EnduranceStackParamList } from './types';
import TodayScreen from '../screens/TodayScreen';
import CalendarScreen from '../screens/CalendarScreen';
import ActivityDetailScreen from '../screens/ActivityDetailScreen';
import ActivityShareScreen from '../screens/ActivityShareScreen';

const Stack = createNativeStackNavigator<EnduranceStackParamList>();
const screenOptions = { headerShown: false, contentStyle: { backgroundColor: '#000' } };

// Aba Home: resumo do dia e da semana.
export function EnduranceTodayStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Today" component={TodayScreen} />
      <Stack.Screen name="ActivityDetail" component={ActivityDetailScreen} />
      <Stack.Screen name="ActivityShare" component={ActivityShareScreen} options={{ presentation: 'fullScreenModal' }} />
    </Stack.Navigator>
  );
}

// Aba Calendário.
export function EnduranceCalendarStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Calendar" component={CalendarScreen} />
      <Stack.Screen name="ActivityDetail" component={ActivityDetailScreen} />
      <Stack.Screen name="ActivityShare" component={ActivityShareScreen} options={{ presentation: 'fullScreenModal' }} />
    </Stack.Navigator>
  );
}
