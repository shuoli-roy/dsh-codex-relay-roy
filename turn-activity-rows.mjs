import { describeActivity } from './codex-activity-labels.mjs';

// One bounded window shared by the root and all of its children. Never persist
// process handles, raw messages, prompts, reasoning, tool arguments or media.
const TAIL = 8192;
const MAX_ROWS = 96;
const MAX_OUTPUT = 32 * 1024;
const groupable = new Set(['read', 'search', 'webSearch', 'listFiles', 'tool']);
export const validId = id => typeof id === 'string' && id.length <= 256 && !!id.trim() && !/[\x00-\x1f]/.test(id);
export const duration = n => Number.isSafeInteger(n) && n >= 0 ? n : undefined;
const clean = s => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '').toWellFormed();
// Detached copies: a short V8 substring can otherwise pin a multi-MiB event.
const copy = s => Buffer.from(s, 'utf16le').toString('utf16le');
export const label = (s, n = 192) => typeof s === 'string' ? clean(s.length > n ? copy(s.slice(0, n - 1)) + '…' : s) : '';
export const reason = e => label(e?.message ?? e, 140);
export function windowState() {
  return { rows: [], closed: new Set(), next: 0, truncated: false };
}

function append(row, field, text) {
  if (typeof text !== 'string' || !text) return;
  const value = (row[field] || '') + text.slice(-TAIL);
  row.truncated ||= value.length > TAIL || text.length > TAIL;
  row[field] = value.length > TAIL || text.length > TAIL ? copy(value.slice(-TAIL)) : value;
}

// A code-mode yield and the native stream can cover the same bytes with
// different chunk boundaries. Do not dedup repeated lines *within* a stream.
function combine(raw, native) {
  if (native.includes(raw)) return native;
  if (raw.includes(native)) return raw;
  // Longest suffix of the yield matching a prefix of the stream (linear time).
  const prefix = new Uint16Array(native.length);
  for (let i = 1, n = 0; i < native.length; i++) {
    while (n && native[n] !== native[i]) n = prefix[n - 1];
    prefix[i] = native[n] === native[i] ? ++n : 0;
  }
  let n = 0;
  for (let i = 0; i < raw.length; i++) {
    while (n && native[n] !== raw[i]) n = prefix[n - 1];
    if (native[n] === raw[i]) n++;
  }
  return raw + native.slice(n);
}

function output(row) {
  const live = combine(row.raw || '', row.native || '');
  // Some versions report just the last chunk in aggregatedOutput.
  if (!row.final || live.endsWith(row.final)) return live;
  return row.final;
}

function classify(row, item) {
  switch (item.type) {
    case 'commandExecution': {
      row.text = label(item.command) || row.text;
      const actions = item.commandActions;
      if (item.command || actions?.length) {
        const oversized = (Array.isArray(actions) && actions.length > 32) || (typeof actions === 'string' && actions.length > TAIL);
        row.kind = oversized ? 'command' : describeActivity({ type: item.type, input: row.text, commandActions: actions }).category;
      }
      break;
    }
    case 'agentMessage': row.kind = 'message'; break;
    case 'webSearch': row.kind = 'webSearch'; row.text = label(item.query); break;
    case 'fileChange': row.kind = 'edit'; row.text = label(item.changes?.[0]?.path); break;
    case 'imageView': row.kind = 'image'; row.text = label(item.path); break;
    case 'mcpToolCall': case 'dynamicToolCall': {
      const name = label(item.tool ?? item.name, 96);
      const origin = label(item.server ?? item.namespace, 80);
      row.text = [origin, name].filter(Boolean).join(' / ');
      row.kind = ['read', 'read_file', 'read_image'].includes(name) ? 'read'
        : ['grep', 'glob', 'search', 'web_search'].includes(name) ? 'search' : 'tool';
      row.tool = JSON.stringify([item.type, origin, name]);
      break;
    }
    default: row.kind = 'tool'; row.text = label(item.tool ?? item.type); row.tool = row.text;
  }
}

function remember(state, key) {
  state.closed.add(key);
  if (state.closed.size > 512) state.closed.delete(state.closed.values().next().value);
}

// Deltas may precede item/started. Join provisional item/process rows only
// within one exact (thread, turn), never on command text or OS PID.
export function observeRow(state, lane, turn, { item, itemId, processId, delta }, method) {
  const raw = method === 'item/codeModeShell/outputDelta';
  const message = method === 'item/agentMessage/delta';
  const done = method === 'item/completed';
  const id = item?.id ?? itemId;
  const pid = item?.type === 'commandExecution' ? item.processId : raw ? processId : null;
  if (raw ? !validId(pid) : !validId(id)) return;
  if (item && (!validId(item.type) || ['reasoning', 'userMessage', 'subAgentActivity'].includes(item.type)
    || (item.type === 'agentMessage' && !lane.key))) { lane.break = true; return; }
  const itemKey = JSON.stringify([lane.key, turn, 'i', id]);
  const processKey = JSON.stringify([lane.key, turn, 'p', pid]);
  if (state.closed.has(raw ? processKey : itemKey)) return;
  const same = r => r.lane === lane && r.turn === turn;
  let row = raw ? undefined : state.rows.find(r => same(r) && r.id === id);
  const byPid = validId(pid) && state.rows.find(r => same(r) && r.pid === pid && (!r.id || raw));
  if (byPid && row && byPid !== row) {
    row.raw = byPid.raw;
    row.truncated ||= byPid.truncated;
    state.rows.splice(state.rows.indexOf(byPid), 1);
  }
  row ||= byPid;
  if (!row) {
    row = { key: String(++state.next), lane, turn, kind: message ? 'message' : 'command', text: '',
      status: 'running', start: duration(item?.startedAtMs) ?? Date.now(), split: lane.break };
    lane.break = false;
    state.rows.push(row);
    if (state.rows.length > MAX_ROWS) { state.rows.shift(); state.truncated = true; }
  }
  if (!raw) row.id = id;
  if (validId(pid)) row.pid = pid;
  if (!item) { append(row, raw ? 'raw' : 'native', delta); return; }
  row.type = item.type;
  classify(row, item);
  if (duration(item.startedAtMs) !== undefined) row.start = item.startedAtMs;
  if (!done) return;
  remember(state, itemKey);
  if (row.pid) remember(state, JSON.stringify([lane.key, turn, 'p', row.pid]));
  const failed = item.error != null || item.result?.isError || item.success === false || (item.exitCode != null && item.exitCode !== 0)
    || ['failed', 'error', 'declined'].includes(item.status);
  row.status = ['interrupted', 'cancelled', 'canceled'].includes(item.status) ? 'interrupted' : failed ? 'failed' : 'completed';
  row.exit = Number.isSafeInteger(item.exitCode) ? item.exitCode : undefined;
  const content = item.contentItems ?? item.result?.content;
  const text = Array.isArray(content) ? content.find(c => typeof c?.text === 'string')?.text : undefined;
  row.reason = reason(item.error || (failed && text));
  row.elapsed = duration(item.durationMs) ?? Math.max(0, (duration(item.completedAtMs) ?? Date.now()) - row.start);
  append(row, 'final', item.type === 'agentMessage' ? item.text : item.aggregatedOutput ?? text);
  const merged = output(row);
  row.truncated ||= merged.length > TAIL;
  row.final = merged.slice(-TAIL);
  row.raw = row.native = '';
}

export function projectRows(state, active = true) {
  const lanes = new Map();
  let left = MAX_OUTPUT;
  const outputs = new Map();
  for (let i = state.rows.length - 1; i >= 0; i--) {
    const row = state.rows[i];
    const full = output(row);
    const tail = left > 0 ? clean(full.slice(-Math.min(TAIL, left))) : '';
    outputs.set(row, { output: tail, truncated: !!row.truncated || tail.length < full.length });
    left -= tail.length;
  }
  for (const row of state.rows) {
    let groups = lanes.get(row.lane);
    if (!groups) lanes.set(row.lane, groups = []);
    const { key, kind, text, exit, reason } = row;
    const status = row.status === 'running' && !active ? 'ended' : row.status;
    const entry = { key, text, exit, reason, status, elapsed: row.elapsed ?? Math.max(0, Date.now() - row.start), ...outputs.get(row) };
    const previous = groups.at(-1);
    const family = JSON.stringify([row.turn, kind, kind === 'tool' ? row.tool : null]);
    if (!row.split && groupable.has(kind) && previous?.family === family) previous.items.push(entry);
    else groups.push({ key, kind, family, items: [entry] });
  }
  for (const groups of lanes.values()) for (const group of groups) delete group.family;
  return lanes;
}
