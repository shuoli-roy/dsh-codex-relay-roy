import { randomUUID } from 'node:crypto';
import { normalize } from 'node:path';
import { aggregate, changeDiff, MAX_DIFF, MAX_FILES, provesEdit, rows, workspaceRows } from './turn-review-diff.mjs';
import { capture, fileName, guarded, openPath, writable } from './turn-review-files.mjs';

function refuse() { throw Object.assign(new Error('Review unavailable.'), { code: 'REVIEW_UNAVAILABLE' }); }
const requireThat = value => { if (!value) refuse(); };
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 256;
const invalidDiff = { added: 0, deleted: 0, hunks: [], unavailable: true };
const validCount = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e9;

function attest(scope, start, change, path, diff) {
  if (!start || start.kind !== change.kind.type || start.text !== change.diff || diff.unavailable) return null;
  const { before, kind } = start;
  const after = capture(scope.cwd, path);
  if (before.parents !== after.parents || before.path !== after.path) return null;
  if (kind === 'update') {
    if (before.text === null || after.text === null || before.mode !== after.mode || !provesEdit(before.text, after.text, diff)) return null;
  } else if (kind === 'add') {
    if (before.text !== null || after.text !== change.diff) return null;
  } else if (kind === 'delete') {
    if (before.text !== change.diff || after.text !== null || (before.mode & 0o111)) return null;
  } else return null;
  return { before, after, diff };
}

// DSH includes simultaneous user edits in workspace/changes. Use it for review,
// NEVER as proof that Codex authored any byte (including additions/deletions).
function attachWorkspace(ctx, scope, state) {
  const session = scope.agent.session;
  const service = ctx.get?.('workspaceChanges');
  if (!service || !state.ended || !Number.isSafeInteger(state.turn)) return;
  const end = session.seq ?? session.events?.length;
  if (!Number.isSafeInteger(end) || end <= state.offset) return;
  const events = session.snapshotEvents?.(state.offset) ?? session.events.slice(state.offset);
  state.offset = end;
  const event = events.findLast(e => e.type === 'workspace/changes' && e.data?.turn === state.turn && session.isOwnSeq?.(e.seq) !== false);
  if (!event) return;
  const summary = service.summary(scope.sessionId, event.seq);
  if (!summary || summary.turn !== state.turn || normalize(summary.cwd) !== normalize(scope.cwd)) return;
  for (const [path, file] of state.files) {
    if (file.origin === 'workspace') state.files.delete(path);
    else file.native = null;
  }
  if (summary.total > summary.files.length || summary.files.length > MAX_FILES) state.partial = true;
  for (const [index, record] of summary.files.slice(0, MAX_FILES).entries()) {
    try {
      const path = fileName(scope.cwd, record.path);
      const native = { seq: event.seq, index };
      const existing = state.files.get(path);
      if (existing) { existing.native = native; continue; }
      requireThat(state.files.size < MAX_FILES && validCount(record.added) && validCount(record.deleted));
      state.files.set(path, { path, id: randomUUID(), native, origin: 'workspace',
        kind: record.binary ? 'binary' : record.oversized ? 'oversized' : 'change',
        added: record.added, deleted: record.deleted });
    } catch { state.partial = true; }
  }
}

function observeItem(ctx, scope, state, item, phase) {
  if (item?.type !== 'fileChange' || !validId(item.id) || !Array.isArray(item.changes)) return;
  if (state.seen.has(item.id)) return;
  if (state.seen.size >= 256 || item.changes.length > MAX_FILES) { state.partial = true; state.unsafe = true; return; }
  const begin = phase === 'start';
  const starts = state.pending.get(item.id);
  if (begin) {
    if (starts || state.pending.size >= 16 || item.status !== 'inProgress') { state.unsafe = true; return; }
    state.pending.set(item.id, new Map());
  } else {
    state.seen.add(item.id);
    state.pending.delete(item.id);
    if (item.status !== 'completed') return;
  }
  for (const change of item.changes) {
    try {
      const original = fileName(scope.cwd, change.path);
      const move = change.kind?.move_path ?? change.kind?.movePath;
      const path = move == null ? original : fileName(scope.cwd, move);
      const kind = move != null ? 'move' : change.kind?.type;
      requireThat(['move', 'update', 'add', 'delete'].includes(kind));
      if (begin) {
        if (kind === 'move' || state.attempts++ >= 24 || typeof change.diff !== 'string'
          || change.diff.length > MAX_DIFF || !writable(ctx, scope) || state.bytes > 2 * 1024 * 1024) continue;
        const list = state.pending.get(item.id);
        if (list.has(path)) { list.set(path, null); continue; }
        try {
          const before = capture(scope.cwd, path);
          state.bytes += (before.size ?? 0) + change.diff.length;
          list.set(path, { before, kind, text: change.diff });
        } catch { /* unavailable evidence is never inferred from the post-image */ }
        continue;
      }
      const old = state.files.get(path);
      requireThat(old || state.files.size < MAX_FILES);
      let diff = invalidDiff, proof = null;
      try {
        requireThat(state.diffBytes < 2 * 1024 * 1024);
        const parsed = changeDiff(kind, change.diff);
        state.diffBytes += change.diff.length;
        state.rows += parsed.hunks.reduce((n, h) => n + h.entries.length, 0);
        requireThat(state.rows <= 16_000);
        diff = parsed;
      } catch { state.partial = true; }
      if (!old && kind !== 'move' && phase === 'finish' && writable(ctx, scope)) {
        try { proof = attest(scope, starts?.get(path), change, path, diff); } catch { /* review only */ }
      }
      if (kind === 'move') {
        const moved = state.files.get(original);
        if (moved) moved.proof = null;
      }
      const file = { path, id: randomUUID(), kind, from: move ? original : null, origin: 'item', proof, ...diff };
      if (old?.origin === 'item') {
        // Without the aggregate we can show the exact sequence, not net counts.
        file.series = true;
        file.added += old.added; file.deleted += old.deleted;
        file.hunks = old.hunks.concat(file.hunks);
        file.unavailable ||= old.unavailable || file.hunks.length > 1000;
      }
      state.files.set(path, file);
    } catch { state.partial = true; }
  }
}

function projectAggregate(scope, state) {
  if (state.aggregate === undefined) return;
  try {
    const net = aggregate(state.aggregate, path => fileName(scope.cwd, path));
    for (const [path, diff] of net) {
      const old = state.files.get(path);
      if (!old && state.files.size >= MAX_FILES) { state.partial = true; continue; }
      const same = old?.kind === diff.kind && old.from === diff.from && !old.unavailable
        && JSON.stringify(old.hunks) === JSON.stringify(diff.hunks);
      if (same) { old.origin = 'turn'; old.series = false; continue; }
      // Different context is normal; contradictory evidence is not. Reject
      // an aggregate with the right line counts but a different actual patch.
      const proof = old?.proof && old.kind === diff.kind && old.added === diff.added && old.deleted === diff.deleted
        && provesEdit(old.proof.before.text ?? '', old.proof.after.text ?? '', diff) ? old.proof : null;
      state.files.set(path, { path, id: randomUUID(), origin: 'turn', proof, ...diff });
    }
    for (const [path, file] of state.files) if (!net.has(path)) {
      file.proof = null;
      if (file.series) state.files.delete(path);
    }
  } catch { state.partial = true; state.unsafe = true; }
  state.aggregate = undefined;
}

export function createTurnReview({ ctx }) {
  const sessions = new Map();
  let disposed = false;
  function forget(id) { sessions.get(id)?.life.abort(); sessions.delete(id); }
  function beforeTurn(scope) { forget(scope.sessionId); }
  function started(scope) {
    if (disposed || !scope.active || !validId(scope.threadId) || !validId(scope.turnId)) return;
    scope.check();
    if (sessions.get(scope.sessionId)?.id === scope.turnId) return;
    forget(scope.sessionId);
    sessions.set(scope.sessionId, { agent: scope.agent, cwd: scope.cwd, thread: scope.threadId, id: scope.turnId,
      turn: scope.location?.turn, offset: scope.agent.session.seq ?? scope.agent.session.events?.length ?? 0,
      files: new Map(), pending: new Map(), seen: new Set(), life: new AbortController(),
      attempts: 0, bytes: 0, diffBytes: 0, rows: 0, partial: false });
  }
  function current(scope) {
    const state = sessions.get(scope.sessionId);
    if (!state || state.agent !== scope.agent || state.id !== scope.turnId || state.thread !== scope.threadId
      || state.cwd !== scope.cwd || state.life.signal.aborted || scope.signal?.aborted) return;
    scope.check();
    return state;
  }
  function onEvent(scope, message) {
    const p = message?.params;
    if (!scope.active || !p || p.threadId !== scope.threadId || (p.turnId ?? p.turn?.id) !== scope.turnId) return;
    if (message.method !== 'turn/completed' && message.method !== 'turn/diff/updated'
      && !(p.item?.type === 'fileChange' && (message.method === 'item/started' || message.method === 'item/completed'))) return;
    const state = current(scope);
    if (!state || state.ended || state.completed) return;
    switch (message.method) {
      case 'item/started': observeItem(ctx, scope, state, p.item, 'start'); break;
      case 'item/completed': observeItem(ctx, scope, state, p.item, 'finish'); break;
      case 'turn/diff/updated':
        if (typeof p.diff === 'string' && p.diff.length <= MAX_DIFF * 4) state.aggregate = p.diff;
        else { state.aggregate = undefined; state.partial = true; state.unsafe = true; }
        break;
      case 'turn/completed':
        if (p.turn?.id !== state.id) return;
        for (const item of (p.turn.items ?? []).slice(0, 512)) observeItem(ctx, scope, state, item, 'final');
        state.completed = true;
        state.success = p.turn.status === 'completed';
        break;
    }
  }
  function afterTurn(scope, outcome) {
    const state = current(scope);
    if (!state || state.ended) return;
    state.ended = true;
    state.pending.clear();
    projectAggregate(scope, state);
    state.safe = state.success && outcome === 'completed' && !state.unsafe;
  }
  function status(scope) {
    const state = current(scope);
    const result = { turnId: scope.turnId ?? null, total: 0, added: 0, deleted: 0, files: [], partial: false, active: !!scope.active };
    if (!state) return result;
    try { attachWorkspace(ctx, scope, state); } catch { state.partial = true; }
    const allow = !!state.safe && !scope.active && writable(ctx, scope);
    for (const file of state.files.values()) {
      const { id, path, kind, added, deleted, origin, from } = file;
      result.files.push({ id, path, kind, added, deleted, origin, from: from ?? null,
        reviewed: !!file.reviewed, undone: !!file.undone, series: !!file.series, workspace: !!file.native,
        canUndo: allow && !!file.proof && !file.undone && !file.conflict, conflict: !!file.conflict });
      result.added += added; result.deleted += deleted;
    }
    result.total = result.files.length; result.partial = state.partial;
    return result;
  }
  async function handle(scope, op, args) {
    const state = current(scope);
    requireThat(state && validId(args?.id));
    const file = [...state.files.values()].find(f => f.id === args.id);
    requireThat(file);
    const guard = () => requireThat(current(scope) === state && state.files.get(file.path) === file);
    if (op === 'diff') {
      if (args.workspace === true || file.origin === 'workspace') {
        const native = file.native;
        const service = ctx.get('workspaceChanges');
        requireThat(native && service);
        const value = await service.diff(scope.sessionId, native.seq, native.index, state.life.signal);
        guard();
        requireThat(native === file.native && value && fileName(scope.cwd, value.path) === file.path);
        const kind = value.kind === 'text' ? !value.before ? 'add' : !value.after ? 'delete' : 'update' : value.kind;
        if (file.origin === 'workspace') file.kind = kind;
        return { kind, workspace: true, coarse: !!value.coarse, rows: value.kind === 'text' ? workspaceRows(value) : [] };
      }
      const lines = file.unavailable ? [] : rows(file);
      requireThat(lines.length <= 8000 && lines.reduce((size, row) => size + row.text.length, 0) <= MAX_DIFF);
      return { kind: file.kind, unavailable: !!file.unavailable, rows: lines };
    }
    if (op === 'open') {
      const line = args.line ?? 1;
      requireThat(Number.isSafeInteger(line) && line > 0 && line <= 1e9);
      return { path: openPath(scope.cwd, file.path), line };
    }
    if (op === 'review') {
      requireThat(typeof args.reviewed === 'boolean' && !state.busy);
      file.reviewed = args.reviewed;
      return { reviewed: file.reviewed };
    }
    requireThat((op === 'preview' || op === 'undo') && state.safe && !scope.active && file.proof
      && !file.undone && !file.conflict && !state.busy && writable(ctx, scope));
    const ticket = state.ticket;
    state.ticket = null;
    if (op === 'undo') requireThat(ticket && ticket.file === file && ticket.expires > Date.now() && args.token === ticket.token && args.confirm === true);
    state.busy = true;
    file.signal = state.life.signal;
    try {
      const previous = await guarded(ctx, scope, file, () => {
        guard();
        if (op === 'undo') requireThat(ticket.expires > Date.now());
      }, op === 'undo', ticket?.previous);
      guard();
      if (op === 'preview') {
        const token = randomUUID(), expires = Date.now() + 60_000;
        state.ticket = { file, token, expires, previous };
        return { token, expires, path: file.path, kind: file.kind, rows: rows(file.proof.diff, true) };
      }
      file.undone = true;
      file.reviewed = true;
      file.proof = null;
      return { undone: true };
    } catch { file.conflict = true; refuse(); }
    finally { state.busy = false; }
  }
  async function action(scope, op, args = {}) {
    try { return await handle(scope, op, args); } catch { refuse(); }
  }
  return { beforeTurn, started, onEvent, afterTurn, status, action, forget,
    dispose() { disposed = true; for (const id of sessions.keys()) forget(id); } };
}
