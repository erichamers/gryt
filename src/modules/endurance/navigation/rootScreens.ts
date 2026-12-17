import CalendarScreen from '../screens/CalendarScreen';
import WorkoutBuilderScreen from '../screens/WorkoutBuilderScreen';
import ActivityDetailScreen from '../screens/ActivityDetailScreen';
import StudentProfileScreen from '../screens/StudentProfileScreen';
import ImportScreen from '../screens/ImportScreen';
import ImportReviewScreen from '../screens/ImportReviewScreen';
import RunScreen from '../screens/RunScreen';

// Telas do treinador abertas para um aluno, na pilha raiz (fora das abas): o calendário do aluno
// (mesma tela do Calendário, com params.student), o treino do dia, a corrida dele, os limiares e zonas
// e a importação com IA para o calendário dele.
export const ENDURANCE_STUDENT_SCREENS: { name: string; component: React.ComponentType }[] = [
  { name: 'StudentCalendar', component: CalendarScreen },
  { name: 'StudentWorkoutBuilder', component: WorkoutBuilderScreen },
  { name: 'StudentActivity', component: ActivityDetailScreen },
  { name: 'StudentProfile', component: StudentProfileScreen },
  { name: 'StudentImport', component: ImportScreen },
  { name: 'StudentImportReview', component: ImportReviewScreen },
];

// Treino pelo celular: a tela do treino em andamento e a corrida salva no fim (pilha raiz, por cima das abas).
export const ENDURANCE_RUN_SCREENS: { name: string; component: React.ComponentType }[] = [
  { name: 'Run', component: RunScreen },
  { name: 'RunActivity', component: ActivityDetailScreen },
];
