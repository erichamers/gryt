import StrengthBuilderScreen from '../screens/StrengthBuilderScreen';
import ExercisePickerScreen from '../screens/ExercisePickerScreen';
import StrengthSessionScreen from '../screens/StrengthSessionScreen';
import StrengthSummaryScreen from '../screens/StrengthSummaryScreen';
import StrengthShareScreen from '../screens/StrengthShareScreen';
import type { StrengthStackParamList } from './types';

// Telas registradas na pilha raiz do app (src/navigation/RootStack).
export const STRENGTH_SCREENS: {
  name: keyof StrengthStackParamList;
  component: React.ComponentType;
  options?: { presentation: 'fullScreenModal' };
}[] = [
  { name: 'StrengthBuilder', component: StrengthBuilderScreen },
  { name: 'ExercisePicker', component: ExercisePickerScreen },
  { name: 'StrengthSession', component: StrengthSessionScreen },
  { name: 'StrengthSummary', component: StrengthSummaryScreen },
  { name: 'StrengthShare', component: StrengthShareScreen, options: { presentation: 'fullScreenModal' } },
];
