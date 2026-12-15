import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  ActivityAdvancedScreen,
  ActivityDetailScreen,
  ActivityShareScreen,
  DeletedActivitiesScreen,
  IntegrationScreen,
  IntegrationsScreen,
  PersonalRecordScreen,
  type IntegrationKey,
  type RecordDistance,
} from '../modules/endurance';
import BugReportScreen from '../core/feedback/BugReportScreen';
import ProfileTab from './ProfileTab';
import { CoachDetailScreen } from '../modules/coach';
import { colors } from '../core/theme';

export type ProfileStackParamList = {
  Profile: undefined;
  DeletedActivities: undefined;
  Integrations: undefined;
  Integration: { key: IntegrationKey };
  BugReport: undefined;
  CoachDetail: undefined;
  /** Recorde de uma distância e as corridas dele (as telas da corrida abrem por cima do Perfil). */
  PersonalRecord: { distance: RecordDistance };
  ActivityDetail: { id: string };
  ActivityAdvanced: { id: string };
  ActivityShare: { id: string };
};

const Stack = createNativeStackNavigator<ProfileStackParamList>();

// Aba Perfil: perfil + telas que abrem a partir dele.
export default function ProfileStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="Profile" component={ProfileTab} />
      <Stack.Screen name="DeletedActivities" component={DeletedActivitiesScreen} />
      <Stack.Screen name="Integrations" component={IntegrationsScreen} />
      <Stack.Screen name="Integration" component={IntegrationScreen} />
      <Stack.Screen name="BugReport" component={BugReportScreen} />
      <Stack.Screen name="CoachDetail" component={CoachDetailScreen} />
      <Stack.Screen name="PersonalRecord" component={PersonalRecordScreen} />
      <Stack.Screen name="ActivityDetail" component={ActivityDetailScreen} />
      <Stack.Screen name="ActivityAdvanced" component={ActivityAdvancedScreen} />
      <Stack.Screen name="ActivityShare" component={ActivityShareScreen} options={{ presentation: 'fullScreenModal' }} />
    </Stack.Navigator>
  );
}
