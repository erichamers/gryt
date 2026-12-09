import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { FEATURES } from '../core/config/features';
import { ModuleSlotsProvider, type ModuleSlots } from '../core/moduleSlots';
import { STRENGTH_SCREENS, StrengthDayItems, StrengthLibraryList, fetchStrengthDoneDays } from '../modules/strength';
import RootTabs from './RootTabs';

const Stack = createNativeStackNavigator();

const slots: ModuleSlots = FEATURES.strength
  ? {
      library: {
        label: 'Força',
        List: StrengthLibraryList,
        onAdd: (navigation) => navigation.navigate('StrengthBuilder', {}),
      },
      days: { fetchDone: fetchStrengthDoneDays, DayItems: StrengthDayItems },
    }
  : {};

// Pilha raiz: abas + telas de módulo que abrem por cima delas (força).
export default function RootStack() {
  return (
    <ModuleSlotsProvider value={slots}>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }}>
        <Stack.Screen name="Tabs" component={RootTabs} />
        {FEATURES.strength &&
          STRENGTH_SCREENS.map((s) => <Stack.Screen key={s.name} name={s.name} component={s.component} />)}
      </Stack.Navigator>
    </ModuleSlotsProvider>
  );
}
