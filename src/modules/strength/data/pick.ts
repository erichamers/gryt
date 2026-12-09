// Resultado da tela de escolher exercício, lido pela tela que a abriu ao voltar ao foco.
let pending: { target: string; ids: string[] } | null = null;

export function setPicked(target: string, ids: string[]) {
  pending = { target, ids };
}

export function takePicked(target: string): string[] {
  if (!pending || pending.target !== target) return [];
  const ids = pending.ids;
  pending = null;
  return ids;
}
