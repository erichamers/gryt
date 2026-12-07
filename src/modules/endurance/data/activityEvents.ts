// Avisos entre telas: corridas mudaram (excluir/restaurar) e o aviso "Desfazer".
type Listener = () => void;
const changeListeners = new Set<Listener>();

export function onActivitiesChanged(fn: Listener): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

export function notifyActivitiesChanged() {
  changeListeners.forEach((fn) => fn());
}

export type UndoToast = { id: number; text: string; onUndo: () => Promise<void> | void };
type ToastListener = (t: UndoToast | null) => void;
const toastListeners = new Set<ToastListener>();
let nextId = 1;

export function onUndoToast(fn: ToastListener): () => void {
  toastListeners.add(fn);
  return () => toastListeners.delete(fn);
}

export function showUndoToast(text: string, onUndo: UndoToast['onUndo']) {
  const toast = { id: nextId++, text, onUndo };
  toastListeners.forEach((fn) => fn(toast));
}
