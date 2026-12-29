/**
 * Compatibility stubs: mounting a process is no longer an authorization to
 * hide native content. In particular the separately installed activity toolview
 * must keep rendering when old turn data still claims takeoverSafe ownership.
 */
export function mountProcess(_sessionId: string, _turn: number): () => void {
  return () => {}
}

export function useProcessPresence(_sessionId: string, _turn: number): boolean {
  return false
}
