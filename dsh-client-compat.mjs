// Public interface adapters shared by both supported DSH generations.
export function sessionPreset(session) {
  if (session?.projectionValues && Object.hasOwn(session.projectionValues, 'agentPreset')) {
    return session.projectionValues.agentPreset;
  }
  return session?.agentPreset;
}

const service = (ctx, name) => typeof ctx.get === 'function' ? ctx.get(name) : ctx[name];

const selectionSources = new WeakMap();

/** Read navigation selection without retaining a Session or inferring it from the catalog. */
export function sessionSelection(ctx) {
  // Desktop 0.2's pure Session Controller catalog no longer owns `current`.
  // UiSession's public scope adapter follows the navigation owner's mainView
  // reference and exposes its binding key; rc3 also supplies this adapter.
  const binding = service(ctx, 'uiSession')?.adapter?.current;
  const source = binding ?? service(ctx, 'sessions')?.list;
  if (typeof source?.getSnapshot !== 'function' || typeof source.subscribe !== 'function') {
    throw new Error('DSH current Session selection interface is unavailable');
  }
  const cached = selectionSources.get(source);
  if (cached) return cached;
  let snapshot = Object.freeze({ current: undefined });
  const mapped = {
    getSnapshot() {
      const value = source.getSnapshot();
      const selected = binding ? value?.key : value?.current;
      const current = typeof selected === 'string' && selected.trim() ? selected : undefined;
      // Selector hooks require stable snapshots even when the binding's other
      // sources change. This mapping owns no selection, scope, or catalog data.
      if (snapshot.current !== current) snapshot = Object.freeze({ current });
      return snapshot;
    },
    subscribe(listener) { return source.subscribe(listener); },
  };
  selectionSources.set(source, mapped);
  return mapped;
}

/** Delegate a rebuilt Session to the official UI navigation owner. */
export function openDshSession(ctx, sessionId) {
  const navigation = service(ctx, 'uiWorkspace');
  if (typeof navigation?.openSession === 'function') return navigation.openSession(sessionId);
  // Legacy-only fallback; do not manufacture 0.2 mainView retain ownership.
  const sessions = service(ctx, 'sessions');
  if (typeof sessions?.open === 'function') return sessions.open(sessionId);
  throw new Error('DSH Session navigation interface is unavailable');
}
export function modelDirectory(ctx, sessionId) {
  const directories = service(ctx, 'modelDirectories');
  if (directories) return directories.directoryFor(sessionId);
  const sessions = service(ctx, 'connection')?.api?.sessions;
  if (!sessions) throw new Error('DSH model selection interface is unavailable');
  return {
    async load() {
      const response = await sessions.models({ sessionId });
      if (!response.result.ok) throw new Error('DSH model discovery failed');
      return response.result.value;
    },
    async select(selection) {
      const response = await sessions.selectModel({ sessionId, ...selection });
      if (!response.result.ok) throw new Error('DSH model selection failed');
    },
  };
}
