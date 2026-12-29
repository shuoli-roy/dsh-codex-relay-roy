export const DEFAULT_WSL_PROXY_URL = "http://127.0.0.1:7897";
export const WSL_PROXY_MODES = Object.freeze(["inherit", "direct", "proxy"]);
export const WSL_PROXY_VARIABLES = Object.freeze([
  "HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy", "ALL_PROXY", "all_proxy", "NO_PROXY", "no_proxy",
]);

// Connect's origin-only idea, not its Windows/Undici global dispatcher.
// Reject ambiguous/control input before WHATWG URL can silently remove it.
export function normalizeWslProxyUrl(value) {
  if (typeof value !== "string" || value.length > 2048 || /[\x00-\x1f\x7f-\x9f\\]/.test(value)) return undefined;
  const input = value.trim();
  if (!/^https?:\/\/[^/?#]+\/?$/i.test(input) || input.includes("@")) return undefined;
  try {
    const url = new URL(input);
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password
      || url.pathname !== "/" || url.search || url.hash
      || url.port && (!/^\d+$/.test(url.port) || Number(url.port) < 1 || Number(url.port) > 65535)) return undefined;
    return url.origin;
  } catch { return undefined; }
}

export function normalizeWslNetworkSettings(source = {}) {
  const wslProxyMode = source.wslProxyMode === undefined ? "inherit" : source.wslProxyMode;
  const wslProxyUrl = normalizeWslProxyUrl(source.wslProxyUrl === undefined ? DEFAULT_WSL_PROXY_URL : source.wslProxyUrl);
  if (!WSL_PROXY_MODES.includes(wslProxyMode) || wslProxyUrl === undefined) {
    throw Object.assign(new TypeError("WSL network mode or credential-free HTTP(S) proxy origin is invalid."), {
      code: "WSL_NETWORK_CONFIG_INVALID",
    });
  }
  return { wslProxyMode, wslProxyUrl };
}

// env options MUST precede every assignment; otherwise GNU env treats --unset
// as the executable. These change only the selected Linux child, never Host env.
export function wslProxyEnvironmentArgs(source = {}) {
  const { wslProxyMode, wslProxyUrl } = normalizeWslNetworkSettings(source);
  if (wslProxyMode === "inherit") return [];
  const unset = WSL_PROXY_VARIABLES.map(name => `--unset=${name}`);
  return wslProxyMode === "direct" ? unset : [...unset,
    `HTTP_PROXY=${wslProxyUrl}`, `HTTPS_PROXY=${wslProxyUrl}`,
    `http_proxy=${wslProxyUrl}`, `https_proxy=${wslProxyUrl}`, "NO_PROXY=localhost,127.0.0.1,::1",
  ];
}

export function networkSelectionFingerprint(selection = {}) {
  const { wslProxyMode, wslProxyUrl } = normalizeWslNetworkSettings(selection);
  return JSON.stringify({ wslProxyMode, wslProxyUrl });
}

export function listWslProxyCandidates(savedUrl) {
  return [...new Set([normalizeWslProxyUrl(savedUrl), ...[7890, 7897, 7900, 7891].map(
    port => `http://127.0.0.1:${port}`)].filter(Boolean))].slice(0, 5);
}
