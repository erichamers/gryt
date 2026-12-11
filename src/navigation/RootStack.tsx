import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useFeature } from '../core/config/features';
import { ModuleSlotsProvider, type ModuleSlots } from '../core/moduleSlots';
import {
  STRENGTH_SCREENS,
  StrengthDayItems,
  StrengthImportCardBody,
  StrengthLibraryList,
  saveImportedStrength,
  StrengthPickerList,
  fetchStrengthDays,
} from '../modules/strength';
import RootTabs from './RootTabs';
import { ENDURANCE_STUDENT_SCREENS } from '../modules/endurance';
import { AcceptInviteScreen } from '../modules/coach';
import { colors } from '../core/theme';

const Stack = createNativeStackNavigator();

const STRENGTH_SLOTS: ModuleSlots = {
  library: {
    label: 'Força',
    List: StrengthLibraryList,
    onAdd: (navigation) => navigation.navigate('StrengthBuilder', {}),
  },
  days: {
    fetchDays: fetchStrengthDays,
    DayItems: StrengthDayItems,
    label: 'Força',
    PickerList: StrengthPickerList,
    onNew: (navigation, day, student) => navigation.navigate('StrengthBuilder', { day, student }),
  },
  importer: {
    CardBody: StrengthImportCardBody,
    open: (navigation, key, day) => navigation.navigate('StrengthBuilder', { importKey: key, day: day ?? undefined }),
    save: saveImportedStrength,
  },
};
const NO_SLOTS: ModuleSlots = {};

// Pilha raiz: abas + telas de módulo que abrem por cima delas (força).
export default function RootStack() {
  const strength = useFeature('strength');
  return (
    <ModuleSlotsProvider value={strength ? STRENGTH_SLOTS : NO_SLOTS}>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="Tabs" component={RootTabs} />
        {/* Treinador: calendário e telas de corrida de um aluno. Aluno: aceitar convite. */}
        {ENDURANCE_STUDENT_SCREENS.map((s) => (
          <Stack.Screen key={s.name} name={s.name} component={s.component} />
        ))}
        <Stack.Screen name="CoachInvite" component={AcceptInviteScreen} />
        {strength &&
          STRENGTH_SCREENS.map((s) => <Stack.Screen key={s.name} name={s.name} component={s.component} options={s.options} />)}
      </Stack.Navigator>
    </ModuleSlotsProvider>
  );
}
