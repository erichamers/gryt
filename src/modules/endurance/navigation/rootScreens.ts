import CalendarScreen from '../screens/CalendarScreen';
import WorkoutBuilderScreen from '../screens/WorkoutBuilderScreen';
import ActivityDetailScreen from '../screens/ActivityDetailScreen';
import StudentProfileScreen from '../screens/StudentProfileScreen';

// Telas do treinador abertas para um aluno, na pilha raiz (fora das abas): o calendário do aluno
// (mesma tela do Calendário, com params.student), o treino do dia, a corrida dele e os limiares e zonas.
export const ENDURANCE_STUDENT_SCREENS: { name: string; component: React.ComponentType }[] = [
  { name: 'StudentCalendar', component: CalendarScreen },
  { name: 'StudentWorkoutBuilder', component: WorkoutBuilderScreen },
  { name: 'StudentActivity', component: ActivityDetailScreen },
  { name: 'StudentProfile', component: StudentProfileScreen },
];
