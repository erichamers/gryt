import { createNativeStackNavigator } from '@react-navigation/native-stack';
import StudentsScreen, { type StudentCardType } from '../screens/StudentsScreen';

const Stack = createNativeStackNavigator();

// Aba Alunos (treinador). O aluno aberto vai para a pilha raiz (calendário do aluno, telas de corrida e força).
export function makeCoachStack(Card: StudentCardType) {
  const Students = () => <StudentsScreen Card={Card} />;
  return function CoachStack() {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000' } }}>
        <Stack.Screen name="Students" component={Students} />
      </Stack.Navigator>
    );
  };
}
