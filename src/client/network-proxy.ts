export type ProxyMode = 'inherit' | 'direct' | 'proxy'
export const DEFAULT_PROXY_URL = 'http://127.0.0.1:7897'
export const NETWORK_RPC_CHANNEL = '/relay-codex-network'
export const PROXY_MODES = ['inherit', 'direct', 'proxy'] as const
export const NETWORK_CLASSIFICATIONS = ['reachable', 'upstream-authentication-required', 'proxy-authentication-required',
  'dns-failure', 'connection-refused', 'timeout', 'tls-failure', 'connect-failure', 'invalid'] as const
export type NetworkClassification = typeof NETWORK_CLASSIFICATIONS[number]
export interface NetworkSelection { mode: ProxyMode; url?: string }
export interface NetworkResult {
  proxyUrl: string | null
  mode: ProxyMode
  reachable: boolean
  classification: NetworkClassification
  status?: number
}
export interface NetworkDTO {
  runtime: { distribution: string; changedAt: number }
  results: NetworkResult[]
  applied: NetworkSelection
  pending: boolean
}

/** An origin only: reject even empty query/fragment and paths normalized away by URL. */
export function normalizeProxyUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null
  const text = value.trim()
  if (!/^https?:\/\/[^/?#\\\s@]+\/?$/i.test(text) || /[\x00-\x1f\x7f-\x9f]/.test(value)) return null
  try {
    const url = new URL(text)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname && !url.username && !url.password &&
      url.pathname === '/' && !url.search && !url.hash && (!url.port || Number(url.port) >= 1 && Number(url.port) <= 65535) ? url.origin : null
  } catch { return null }
}
export function isProxyMode(value: unknown): value is ProxyMode {
  return PROXY_MODES.includes(value as ProxyMode)
}
export function networkSelection(mode: unknown, url: unknown): NetworkSelection | null {
  if (mode === undefined) mode = 'inherit'
  if (!isProxyMode(mode)) return null
  if (mode !== 'proxy') return { mode }
  const origin = normalizeProxyUrl(url === undefined ? DEFAULT_PROXY_URL : url)
  return origin ? { mode, url: origin } : null
}
export function sameNetwork(a: NetworkSelection | null, b: NetworkSelection | null): boolean {
  return Boolean(a && b && a.mode === b.mode && a.url === b.url)
}
export function transportReachable(result: NetworkResult): boolean {
  return result.reachable && (result.classification === 'reachable' || result.classification === 'upstream-authentication-required') && result.status !== 407
}
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
export function decodeNetworkDTO(value: unknown, method: 'probe' | 'detect'): NetworkDTO | null {
  if (!record(value) || !record(value.runtime) || typeof value.runtime.distribution !== 'string' ||
    !value.runtime.distribution.trim() || /[\/\\\x00-\x1f\x7f]/.test(value.runtime.distribution) ||
    typeof value.runtime.changedAt !== 'number' || !Number.isSafeInteger(value.runtime.changedAt) || value.runtime.changedAt < 0 ||
    !Array.isArray(value.results) || (method === 'probe' ? value.results.length !== 1 : value.results.length > 5) ||
    typeof value.pending !== 'boolean' || !record(value.applied) || !isProxyMode(value.applied.mode)) return null
  const applied = networkSelection(value.applied.mode, value.applied.url)
  if (!applied || (applied.mode === 'proxy' ? applied.url !== value.applied.url : value.applied.url !== undefined)) return null
  const results: NetworkResult[] = []
  const seen = new Set<string>()
  for (const item of value.results) {
    if (!record(item) || !isProxyMode(item.mode) || typeof item.reachable !== 'boolean' ||
      !NETWORK_CLASSIFICATIONS.includes(item.classification as NetworkClassification) ||
      (item.status !== undefined && (typeof item.status !== 'number' || !Number.isInteger(item.status) || item.status < 100 || item.status > 599))) return null
    if (item.mode === 'proxy' ? normalizeProxyUrl(item.proxyUrl) !== item.proxyUrl || typeof item.proxyUrl !== 'string' : item.proxyUrl !== null) return null
    if (method === 'detect' && item.mode !== 'proxy') return null
    const classification = item.classification as NetworkClassification
    if (item.reachable !== (classification === 'reachable' || classification === 'upstream-authentication-required') ||
      (classification === 'upstream-authentication-required' && item.status !== 401 && item.status !== 403) ||
      (item.status === 407 && classification !== 'proxy-authentication-required') ||
      (classification === 'proxy-authentication-required' && item.status !== 407) ||
      ((item.status === 401 || item.status === 403) && classification !== 'upstream-authentication-required')) return null
    const key = `${item.mode}:${item.proxyUrl}`
    if (seen.has(key)) return null
    seen.add(key)
    results.push({ proxyUrl: item.proxyUrl as string | null, mode: item.mode, reachable: item.reachable,
      classification, ...(item.status === undefined ? {} : { status: item.status as number }) })
  }
  return { runtime: { distribution: value.runtime.distribution, changedAt: value.runtime.changedAt }, results, applied, pending: value.pending }
}
