// Visibility/refresh signal only; never computes native context occupancy.
// DSH reports real usage with provider-specific optional cache buckets.
export function tokenUsageFingerprint(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = ['uncachedInputTokens','inputTokens','outputTokens','cacheReadTokens','cacheWriteTokens','totalTokens'];
  const values = keys.map(key => value[key]);
  if (values.some(value => value !== undefined && (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0))) return null;
  const buckets = values.map(value => value ?? 0);
  return buckets.some(value => value > 0) ? buckets.join(':') : null;
}
