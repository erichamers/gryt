import { createNativeStackNavigator } from '@react-navigation/native-stack';
import StudentsScreen, { type StudentCardType } from '../screens/StudentsScreen';
import { colors } from '../../../core/theme';

const Stack = createNativeStackNavigator();

// Aba Alunos (treinador). O aluno aberto vai para a pilha raiz (calendário do aluno, telas de corrida e força).
export function makeCoachStack(Card: StudentCardType) {
  const Students = () => <StudentsScreen Card={Card} />;
  return function CoachStack() {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="Students" component={Students} />
      </Stack.Navigator>
    );
  };
}
