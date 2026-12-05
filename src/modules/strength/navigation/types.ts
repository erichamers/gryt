import { UserRoutine, WorkoutSession } from '../types';

export type HomeStackParamList = {
  Routines: undefined;
  Workout: { routine: UserRoutine; deletable: boolean };
  CreateRoutine: { editingRoutine?: UserRoutine };
  SessionDetail: { session: WorkoutSession };
};

export type WorkoutsStackParamList = {
  Workouts: undefined;
  Workout: { routine: UserRoutine; deletable: boolean };
  CreateRoutine: { editingRoutine?: UserRoutine };
};

export type HistoryStackParamList = {
  History: undefined;
  SessionDetail: { session: WorkoutSession };
};

// O tipo das abas raiz mora no app; reexportado aqui para as telas da musculação.
export type { RootTabParamList } from '../../../navigation/types';
