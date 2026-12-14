const KEY = 'pipelines:chunk-reload-at';
const WINDOW_MS = 60_000;

/** Recarrega a página uma única vez por minuto quando um pacote carregado sob demanda falha. Devolve true se recarregou. */
export function recoverFromChunkFailure(storage: Pick<Storage, 'getItem' | 'setItem'>, reload: () => void, now = Date.now()): boolean {
  try {
    const last = Number(storage.getItem(KEY) || 0);
    if (now - last < WINDOW_MS) return false;
    storage.setItem(KEY, String(now));
  } catch {
    return false;
  }
  reload();
  return true;
}
