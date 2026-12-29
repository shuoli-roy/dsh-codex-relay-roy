// Only App Server rate-limit windows are exposed; no credentials, credits, or counts.
const UNAVAILABLE = Object.freeze({ available: false });
const WEEKLY_MINS = 10_080;
const FIVE_HOUR_MINS = 300;
const MAX_RETRY_MS = 300_000;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function sanitizeWindow(window) {
  if (!isRecord(window) || ![WEEKLY_MINS, FIVE_HOUR_MINS].includes(window.windowDurationMins)) return null;
  const used = window.usedPercent;
  if (typeof used !== "number" || !Number.isFinite(used) || used < 0 || used > 100) return null;
  const result = { usedPercent: used === 0 ? 0 : used, remainingPercent: 100 - used };
  // App Server reports Unix seconds, not milliseconds; missing/invalid resets stay absent.
  if (Number.isFinite(window.resetsAt) && window.resetsAt >= 0 && window.resetsAt <= Number.MAX_SAFE_INTEGER) {
    result.resetsAt = window.resetsAt;
  }
  return result;
}

function sanitizeBucket(snapshot, mapKey) {
  if (!isRecord(snapshot)) throw new Error("Invalid rate-limit snapshot");
  const { limitId, normalModelSlug } = snapshot;
  if (limitId != null && typeof limitId !== "string") throw new Error("Invalid rate-limit bucket");
  if (normalModelSlug != null && typeof normalModelSlug !== "string") throw new Error("Invalid model slug");
  if (mapKey != null && limitId != null && mapKey !== limitId) throw new Error("Mismatched rate-limit bucket");

  const windows = {};
  for (const window of [snapshot.primary, snapshot.secondary]) {
    if (!isRecord(window)) continue;
    const name = window.windowDurationMins === WEEKLY_MINS ? "weekly"
      : window.windowDurationMins === FIVE_HOUR_MINS ? "fiveHour" : null;
    if (!name) continue;
    // Two purported windows of the same duration have no unambiguous quota.
    if (Object.hasOwn(windows, name)) throw new Error("Ambiguous rate-limit window");
    windows[name] = sanitizeWindow(window);
  }
  return { limitId: limitId ?? mapKey ?? null, normalModelSlug: normalModelSlug ?? null, windows };
}

function sanitizeBuckets(response) {
  if (!isRecord(response) || !("rateLimits" in response || "rateLimitsByLimitId" in response)) {
    throw new Error("Invalid rate-limit response");
  }
  const buckets = [];
  const byId = response.rateLimitsByLimitId;
  if (byId != null) {
    if (!isRecord(byId)) throw new Error("Invalid rate-limit buckets");
    for (const [id, snapshot] of Object.entries(byId)) {
      if (snapshot != null) buckets.push(sanitizeBucket(snapshot, id));
    }
  }
  if (response.rateLimits != null) {
    const primary = sanitizeBucket(response.rateLimits);
    // The keyed bucket is authoritative if the default snapshot duplicates it.
    if (primary.limitId == null || !buckets.some((bucket) => bucket.limitId === primary.limitId)) {
      buckets.push(primary);
    }
  }
  return buckets;
}

function selectQuota(buckets, modelSlug) {
  if (!buckets?.length) return UNAVAILABLE;
  const matches = typeof modelSlug === "string" && modelSlug.length
    ? buckets.filter((bucket) => bucket.normalModelSlug === modelSlug) : [];
  if (matches.length > 1) return UNAVAILABLE;
  let selected = matches[0];
  if (!selected) {
    const codex = buckets.filter((bucket) => bucket.limitId === "codex");
    if (codex.length > 1) return UNAVAILABLE;
    selected = codex[0] ?? (buckets.length === 1 ? buckets[0] : null);
  }
  if (!selected) return UNAVAILABLE;
  const { weekly, fiveHour } = selected.windows;
  if (!weekly && !fiveHour) return UNAVAILABLE;
  // Return fresh copies so callers cannot alter cached sanitized windows.
  return {
    ...(weekly ? { weekly: { ...weekly } } : {}),
    ...(fiveHour ? { fiveHour: { ...fiveHour } } : {}),
  };
}

/**
 * @param {{request: (method: string, params: object) => Promise<unknown>, now?: () => number, ttlMs?: number}} options
 * read({modelSlug?}) returns only percentage windows or {available:false}.
 * No timers: one coalesced request at a time, no more often than ttlMs; failures
 * back off exponentially from ttlMs to at most max(ttlMs, five minutes).
 */
export class CodexQuotaReader {
  #request;
  #now;
  #ttlMs;
  #buckets = null;
  #inFlight = null;
  #nextPollAt = -Infinity;
  #failures = 0;
  #generation = 0;

  constructor({ request, now = Date.now, ttlMs = 60_000 } = {}) {
    if (typeof request !== "function" || typeof now !== "function" || !Number.isFinite(ttlMs) || ttlMs <= 0) {
      throw new TypeError("CodexQuotaReader requires request, now, and a positive ttlMs");
    }
    this.#request = request;
    this.#now = now;
    this.#ttlMs = ttlMs;
  }

  async read({ modelSlug } = {}) {
    const readGeneration = this.#generation;
    if (!this.#inFlight && this.#now() >= this.#nextPollAt) {
      const generation = this.#generation;
      this.#nextPollAt = this.#now() + this.#ttlMs;
      const pending = this.#refresh(generation);
      this.#inFlight = pending;
      void pending.then(() => {
        if (this.#inFlight === pending) this.#inFlight = null;
      });
    }
    if (this.#inFlight) await this.#inFlight;
    if (readGeneration !== this.#generation) return UNAVAILABLE;
    return selectQuota(this.#buckets, modelSlug);
  }

  // Use on account/rateLimits/updated (or an account change). A notification
  // discards stale data but cannot bypass the minimum polling interval.
  invalidate({ fresh = false } = {}) {
    this.#generation++;
    this.#buckets = null;
    if (fresh) {
      // A different account/state domain must not inherit another account's
      // throttle, backoff or pending request. Late results remain generation-gated.
      this.#nextPollAt = -Infinity;
      this.#failures = 0;
      this.#inFlight = null;
    }
  }

  async #refresh(generation) {
    try {
      const response = await this.#request("account/rateLimits/read", { excludeResetCreditDetails: true });
      if (this.#generation !== generation) return;
      this.#buckets = sanitizeBuckets(response);
      this.#failures = 0;
      this.#nextPollAt = this.#now() + this.#ttlMs;
    } catch {
      // Never expose exception text: it may contain credentials or account data.
      if (this.#generation !== generation) return;
      this.#buckets = null;
      this.#failures = Math.min(this.#failures + 1, 32);
      const retryMs = Math.min(this.#ttlMs * 2 ** (this.#failures - 1), Math.max(this.#ttlMs, MAX_RETRY_MS));
      this.#nextPollAt = this.#now() + retryMs;
    }
  }
}
