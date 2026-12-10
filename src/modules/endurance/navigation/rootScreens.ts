import CalendarScreen from '../screens/CalendarScreen';
import WorkoutBuilderScreen from '../screens/WorkoutBuilderScreen';
import ActivityDetailScreen from '../screens/ActivityDetailScreen';

// Telas do treinador abertas para um aluno, na pilha raiz (fora das abas): o calendário do aluno
// (mesma tela do Calendário, com params.student), o treino do dia e a corrida dele.
export const ENDURANCE_STUDENT_SCREENS: { name: string; component: React.ComponentType }[] = [
  { name: 'StudentCalendar', component: CalendarScreen },
  { name: 'StudentWorkoutBuilder', component: WorkoutBuilderScreen },
  { name: 'StudentActivity', component: ActivityDetailScreen },
];
