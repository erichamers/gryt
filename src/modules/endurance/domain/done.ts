// Junta as corridas de um dia aos treinos planejados desse dia, por ordem de horário:
// a primeira corrida conta como feito do primeiro treino, e assim por diante.
// Corridas que sobram continuam com card próprio.
export function pairDone<P extends { id: string }, A extends { id: string; startTime: string }>(
  planned: P[],
  runs: A[],
): { doneBy: Record<string, A>; loose: A[] } {
  const sorted = [...runs].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const doneBy: Record<string, A> = {};
  planned.forEach((p, i) => {
    if (sorted[i]) doneBy[p.id] = sorted[i];
  });
  return { doneBy, loose: sorted.slice(planned.length) };
}
