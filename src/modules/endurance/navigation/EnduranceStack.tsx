import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { EnduranceStackParamList } from './types';
import EnduranceHomeScreen from '../screens/EnduranceHomeScreen';

const Stack = createNativeStackNavigator<EnduranceStackParamList>();

export default function EnduranceStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="EnduranceHome" component={EnduranceHomeScreen} />
    </Stack.Navigator>
  );
}
