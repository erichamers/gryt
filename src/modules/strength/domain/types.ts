// Tipos do módulo de força.

/** Região do desenho do corpo (slugs do react-native-body-highlighter). */
export type Muscle =
  | 'chest'
  | 'upper-back'
  | 'lower-back'
  | 'trapezius'
  | 'deltoids'
  | 'biceps'
  | 'triceps'
  | 'forearm'
  | 'abs'
  | 'obliques'
  | 'quadriceps'
  | 'hamstring'
  | 'gluteal'
  | 'calves'
  | 'adductors'
  | 'tibialis';

export type Exercise = {
  id: string;
  name: string;
  /** Músculo principal. */
  target: Muscle;
  secondary: Muscle[];
  equipment: string;
  instructions: string[];
};

/** Série. No treino salvo é o planejado; na sessão é o feito (done marca a série concluída). */
export type SetEntry = { kg: number | null; reps: number | null; done?: boolean };

export type WorkoutExercise = {
  /** Chave estável na lista (o mesmo exercício pode aparecer duas vezes). */
  key: string;
  /** Vazio só em rascunho importado, quando a IA não achou o exercício no catálogo (label = como veio no texto). */
  exerciseId: string;
  sets: SetEntry[];
  restS: number;
  label?: string;
};

export type StrengthWorkout = {
  id: string;
  name: string;
  exercises: WorkoutExercise[];
  updatedAt: string;
  /** Biblioteca do treinador: treino montado ou importado para um aluno (grupo "Alunos"). */
  forStudents?: boolean;
};

export type StrengthSession = {
  id: string;
  workoutId: string | null;
  status: 'planned' | 'done';
  /** YYYY-MM-DD */
  day: string;
  name: string;
  exercises: WorkoutExercise[];
  startedAt: string | null;
  endedAt: string | null;
  load: number | null;
  /** Esforço da sessão, 1–10. */
  rpe: number | null;
  /** Agendada pelo treinador; prescribed = exercícios como ele mandou (o aluno pode mudar). */
  coachId?: string | null;
  prescribed?: WorkoutExercise[] | null;
};
