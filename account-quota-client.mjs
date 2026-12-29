// Pure settings-only DTO/transport helpers. No timers, credential or model RPC.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const invalid = () => { throw new Error('Invalid account quota response'); };

export function parseAccountQuota(value, accountFence) {
  if (!record(value) || !record(value.snapshot) || value.snapshot.accountFence !== accountFence
    || !record(value.quota)) return invalid();
  const input = value.quota;
  let quota;
  if (input.available === false) quota = { available: false };
  else {
    quota = {};
    for (const name of ['fiveHour', 'weekly']) {
      const window = input[name];
      if (window === undefined) continue;
      if (!record(window) || !Number.isFinite(window.usedPercent) || window.usedPercent < 0 || window.usedPercent > 100
        || !Number.isFinite(window.remainingPercent) || Math.abs(window.remainingPercent - (100 - window.usedPercent)) > 1e-9) return invalid();
      quota[name] = { usedPercent: window.usedPercent, remainingPercent: window.remainingPercent };
      if (window.resetsAt !== undefined) {
        if (!Number.isSafeInteger(window.resetsAt) || window.resetsAt < 0) return invalid();
        quota[name].resetsAt = window.resetsAt;
      }
    }
    if (!Object.keys(quota).length) return invalid();
  }
  return { snapshot: value.snapshot, quota };
}

export async function readAccountQuota({ accountFence, signal, fetcher = fetch, rpc }) {
  let value;
  if (rpc) {
    const result = await rpc.call('/relay-codex-account', 'quota', { accountFence }, signal);
    signal.throwIfAborted();
    if (!record(result) || result.ok !== true) return invalid();
    value = result.value;
  } else {
    const response = await fetcher('/api/relay/codex/account/quota', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', signal,
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ accountFence }),
    });
    if (!response.ok) return invalid();
    value = await response.json();
  }
  signal.throwIfAborted();
  return parseAccountQuota(value, accountFence);
}
