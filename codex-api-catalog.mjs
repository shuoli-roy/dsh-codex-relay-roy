import { createHash } from 'node:crypto';
import { API_PROFILE_GUARD, API_KEY_READER } from './codex-api-profile.mjs';

// Neither API response strings nor credential material cross the WSL boundary.
// Only fixed failure categories or a count and indices into the native picker.
export const API_CATALOG_SCRIPT = String.raw`
import os, signal, sys, resource
signal.alarm(10)
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
os.dup2(os.open(os.devnull, os.O_WRONLY), 2)
` + API_PROFILE_GUARD + String.raw`
import hashlib, http.client, re, ssl, urllib.parse
expected, candidates, proxy_mode, explicit_proxy = sys.argv[5:9]
require(mode == 'catalog' and expected == identity+':'+file_stamp(a))
candidates = candidates.split(',') if candidates else []
require(len(candidates) <= 500 and all(re.fullmatch('[0-9a-f]{32}', x) for x in candidates))

def fail(reason):
    print(json.dumps({'failure':reason}))
    sys.exit(0)

` + API_KEY_READER + String.raw`
def lookup(key, proxy):
    host = 'api.openai.com'
    context = ssl.create_default_context()
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    # HTTPSConnection uses CONNECT then verifies TLS against the tunnel host.
    # No Authorization on CONNECT. Never turn an unsupported proxy into direct.
    if proxy:
        p = urllib.parse.urlsplit(proxy)
        if p.scheme != 'http' or not p.hostname or p.username is not None or p.password is not None or p.path not in ('','/') or p.query or p.fragment or p.port == 0:
            fail('PROXY')
        conn = http.client.HTTPSConnection(p.hostname, p.port or 80, timeout=6, context=context)
        conn.set_tunnel(host,443)
    else:
        conn = http.client.HTTPSConnection(host,443, timeout=6, context=context)
    try:
        conn.request('GET','/v1/models',headers={'Authorization':'Bearer '+key,'Accept':'application/json','Accept-Encoding':'identity','Connection':'close'})
        response = conn.getresponse()
        if response.status in (401,403): fail('DENIED')
        if response.status == 429: fail('LIMIT')
        if response.status != 200: fail('HTTP') # including every redirect
        if response.getheader('Content-Type','').split(';')[0].strip().lower() != 'application/json' or response.getheader('Content-Encoding','identity').lower() != 'identity': fail('INVALID')
        length = response.getheader('Content-Length')
        if length is not None and (not re.fullmatch('[0-9]{1,8}',length) or int(length)>1048576): fail('INVALID')
        raw = response.read(1048577)
        if len(raw)>1048576 or length is not None and int(length)!=len(raw): fail('INVALID')
    finally:
        conn.close()
    try:
        body = json.loads(raw.decode('utf-8'), object_pairs_hook=unique)
        if not isinstance(body,dict) or body.get('object')!='list' or body.get('has_more') or 'error' in body: fail('INVALID')
        rows = body['data']
        if not isinstance(rows,list) or len(rows)>5000: fail('INVALID')
        ids = set()
        for item in rows:
            name = item['id']
            if not isinstance(name,str) or not re.fullmatch('[!-~]{1,512}', name) or key in name: fail('INVALID')
            ids.add(hashlib.sha256(name.encode('ascii')).hexdigest()[:32])
        return {'total':len(ids),'matched':[i for i,digest in enumerate(candidates) if digest in ids]}
    except Exception: fail('INVALID')

proxy = explicit_proxy if proxy_mode == 'proxy' else ''
if proxy_mode == 'inherit':
    proxy = next((os.environ[x] for x in ('https_proxy','HTTPS_PROXY','all_proxy','ALL_PROXY') if os.environ.get(x)), '')
os.environ.clear() # no TLS key log, custom CA, endpoint or credential overrides
try: key = open_key()
except Exception: fail('PROFILE')
try: result = lookup(key, proxy)
except Exception: fail('NETWORK')
if file_stamp(auth.lstat()) != file_stamp(a) or not os.path.samestat(root.lstat(),s): fail('PROFILE')
print(json.dumps(result))
`;

export function apiCatalogError(reason = 'PROFILE') {
  return Object.assign(new Error('OpenAI model listing was not confirmed.'), {
    code: `CODEX_CLI_API_${reason}`, statusCode: reason === 'PROFILE' ? 409 : 502,
  });
}

// Listing cannot attest to per-model reasoning support. Never promote CLI-only
// levels to an API choice or invent a missing default.
const PLATFORM_LEVELS = new Set(['none','minimal','low','medium','high','xhigh','max']);

// A stale DSH selection or restored thread can bypass the picker. Guard the
// dedicated API profile only; a native ChatGPT catalog can offer more levels.
export function assertApiEffort(effort) {
  if (effort == null || PLATFORM_LEVELS.has(effort)) return;
  const code = 'UNSUPPORTED_REASONING_EFFORT';
  const message = 'This reasoning level is unavailable for the OpenAI API profile. Select a supported level in the model menu before sending again.';
  // DSH 0.4 accepts an own failure snapshot with a matching code across package
  // boundaries. Keep the independent native runtime free of DSH imports.
  throw Object.assign(new Error(message), { code, failure: { code, message }, retryable: false });
}

export function apiNativeRow(row) {
  const levels = (row.supportedReasoningEfforts ?? []).filter(item =>
    PLATFORM_LEVELS.has(typeof item === 'string' ? item : item.reasoningEffort));
  const offered = levels.some(item => (typeof item === 'string' ? item : item.reasoningEffort) === row.defaultReasoningEffort);
  return { ...row, supportedReasoningEfforts: levels, defaultReasoningEffort: offered ? row.defaultReasoningEffort : null };
}

export async function fetchApiIntersection(models, run) {
  // App Server's model field is the native invocation slug, not its display
  // name, picker alias or a guessed relative/snapshot of an API model.
  const native = new Map();
  for (const row of models) {
    const id = row.model ?? row.id;
    if (row.hidden === true || typeof id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,255}$/.test(id)
      || /sk-/i.test(id) || native.has(id)) continue;
    native.set(id, { ...row, id });
  }
  if (native.size > 500) throw apiCatalogError('INVALID');
  const hashes = [...native.keys()].map(id => createHash('sha256').update(id).digest('hex').slice(0,32));
  let result;
  try {
    const reply = await run(hashes.join(','));
    if (reply.code !== 0 || reply.signal || reply.stderr?.length || reply.stdout.length > 4096) throw Error();
    result = JSON.parse(String(reply.stdout));
  } catch { throw apiCatalogError('NETWORK'); }
  if (['DENIED','LIMIT','NETWORK','INVALID','HTTP','PROFILE','PROXY'].includes(result?.failure)) {
    throw apiCatalogError(result.failure);
  }
  const { total, matched } = result ?? {};
  if (!Number.isSafeInteger(total) || total < 0 || total > 5000 || !Array.isArray(matched) || matched.length > total
    || matched.some((i,n) => !Number.isSafeInteger(i) || i < 0 || i >= native.size || n && i <= matched[n-1])) {
    throw apiCatalogError('INVALID');
  }
  const rows = [...native.values()];
  return { models: matched.map(i => rows[i]), total, native: rows.length };
}
