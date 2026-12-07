import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DeletedActivitiesScreen } from '../modules/endurance';
import ProfileTab from './ProfileTab';

export type ProfileStackParamList = {
  Profile: undefined;
  DeletedActivities: undefined;
};

const Stack = createNativeStackNavigator<ProfileStackParamList>();

// Aba Perfil: perfil + telas que abrem a partir dele.
export default function ProfileStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }}>
      <Stack.Screen name="Profile" component={ProfileTab} />
      <Stack.Screen name="DeletedActivities" component={DeletedActivitiesScreen} />
    </Stack.Navigator>
  );
}
