export type EnduranceStackParamList = {
  Today: undefined;
  Calendar: undefined;
  WorkoutLibrary: undefined;
  ActivityDetail: { id: string };
  ActivityShare: { id: string };
  /** Sem id: treino novo. Com day: agenda o treino novo nesse dia ao salvar. Com plannedId: aberto a partir de um dia agendado. */
  WorkoutBuilder: { id?: string; day?: string; plannedId?: string };
};
