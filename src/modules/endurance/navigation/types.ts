export type EnduranceStackParamList = {
  Today: undefined;
  /** Com day: abre o calendário nesse dia (vindo da barra da semana na Home). */
  Calendar: { day?: string } | undefined;
  WorkoutLibrary: undefined;
  ActivityDetail: { id: string };
  ActivityShare: { id: string };
  ActivityAdvanced: { id: string };
  /** Sem id: treino novo. Com day: agenda o treino novo nesse dia ao salvar. Com plannedId: aberto a partir de um dia agendado. */
  WorkoutBuilder: { id?: string; day?: string; plannedId?: string };
};
