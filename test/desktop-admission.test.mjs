// Integration with the installed DSH services. Run with Electron in Node mode
// for a Desktop ASAR. No listener, browser, live profile, WSL or Codex process.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { inject } from '../host-plugin.js';
import { inject as publishedInject } from '../lib/host-plugin.js';
import { registerCodexRelayAuthRoutes } from '../codex-relay-auth-route.js';
import { registerCodexCliSettingsRoute } from '../codex-cli-settings-route.js';
import { registerCodexNetworkRoutes } from '../codex-network-route.js';
import { registerCodexMaintenanceRoutes } from '../codex-cli-maintenance-route.js';
import { registerCodexStatusRoute } from '../codex-status-route.js';
import { registerWorkbenchRoutes } from '../turn-routes.mjs';
import { registerMediaRoutes } from '../media-route.mjs';
import { admittedOwnerPeer, readmittedOwner } from '../codex-request-authority.mjs';

const installed = process.env.DSH_INSTALL_DIR;
const requireDsh = createRequire(installed ? resolve(installed, 'package.json') : import.meta.url);
const available = installed && (!installed.includes('app.asar') || process.versions.electron);

test('published Host declares the same Connection dependencies as the source', () => {
  assert.deepEqual(publishedInject, inject);
  assert.ok(inject.includes('connection'));
  assert.ok(inject.includes('connection:authentication'), 'Cordis scopes admit() to the calling plugin');
});

test('WebServer admission is authoritative; later checks reject revoked or replaced owners', () => {
  const abort = new AbortController();
  const owner = { id: 'one', principal: { kind: 'owner' }, interactions: 'answer', signal: abort.signal };
  const other = { ...owner, id: 'two', signal: new AbortController().signal };
  let calls = 0;
  const connection = { admit() { calls++; return { peer: other }; } };
  assert.equal(admittedOwnerPeer(connection, {}, owner), owner);
  assert.equal(admittedOwnerPeer(connection, {}, { ...owner, interactions: 'none' }), undefined);
  assert.equal(admittedOwnerPeer(connection, {}, { ...owner, principal: { kind: 'guest' } }), undefined);
  assert.equal(calls, 0, 'do not override an explicit WebServer Peer');
  assert.equal(readmittedOwner(connection, {}, owner), undefined, 'a different owner cannot finish the operation');
  assert.equal(calls, 1);
  abort.abort();
  assert.equal(admittedOwnerPeer(connection, {}, owner), undefined);
  assert.equal(readmittedOwner(connection, {}, owner), undefined);
  assert.equal(admittedOwnerPeer(connection, {}), other, 'a direct call still requires Connection admission');
});

test('real DSH Client / Connection / Desktop owner can read status, switch and reach protected RPCs', {
  skip: available ? false : 'Run with DSH_INSTALL_DIR and its ASAR-aware Electron in Node mode', timeout: 10_000,
}, async t => {
  const { Context } = requireDsh('@deepseek-ai/cordis');
  const Connection = requireDsh('@deepseek-ai/dsh-client-connection');
  const Client = requireDsh('@deepseek-ai/dsh-client-connection/client');
  const Desktop = requireDsh('@deepseek-ai/dsh-host-authentication-desktop');
  const host = new Context();
  const client = new Context();
  t.after(async () => { await client.fiber.dispose(); await host.fiber.dispose(); });

  // Capture the WebServer registry rather than binding a port. The real
  // webserver/authorize listener and the Client JSON codec run unmodified.
  const routes = new Map();
  host.provide('webServer', { register(route) {
    assert.equal(routes.has(route.path), false);
    routes.set(route.path, route);
    return () => routes.delete(route.path);
  } });
  host.provide('tools', {});
  await host.plugin(Connection).await();
  const secret = randomBytes(32).toString('base64url');
  await host.plugin(Desktop, { readSecret: () => secret }).await();
  const apiOnly = host.connection.createPeer({ principal: { kind: 'owner' }, interactions: 'none' });
  host.connection.authentication.register({ authenticate: req => req.headers.cookie === 'fixture=api' ? apiOnly : undefined });
  const desktopCookie = `dsh-desktop-session=${secret}`;
  const native = [];
  const runtime = {
    isNativeRuntime: () => true, isReloadSafe: () => true,
    subscribeNotification: () => () => {}, listModels: () => [],
    status: () => ({ state: 'connected', changedAt: 10 }),
    async request(method, payload) {
      native.push([method, payload]);
      if (method === 'account/read') return { account: { type: 'apiKey' } };
      if (method === 'configRequirements/read') return { requirements: null };
      if (method === 'config/read') return { config: {} };
      assert.fail('No other native operations are allowed');
    },
    detectNetwork: async () => ({ results: [] }), probeNetwork: () => assert.fail('No probes'),
  };
  const adapter = { statusForSession: () => null, media: { pending: new Map() } };
  let scopedConnection;
  await host.plugin({
    inject: publishedInject.filter(key => ['webServer', 'connection', 'connection:authentication', 'tools'].includes(key)),
    apply(ctx) {
      scopedConnection = ctx.connection;
      const dispose = [
        registerCodexStatusRoute(ctx, { runtime, adapter }),
        registerCodexRelayAuthRoutes(ctx, { runtime }),
        registerCodexCliSettingsRoute(ctx, { runtime }),
        registerCodexNetworkRoutes(ctx, { runtime }),
        registerCodexMaintenanceRoutes(ctx, { service: { read: async () => ({ ok: true }), dispose() {} } }),
        registerWorkbenchRoutes(ctx, { status: () => ({ active: false }) }),
        registerMediaRoutes(ctx, adapter),
      ];
      return async () => { for (const off of dispose.reverse()) await off(); };
    },
  }).await();

  // Match forwardWebRequest: the app's Host, Origin, Cookie and Sec-Fetch-Site
  // are stripped. The synthetic credential belongs only to this test Context.
  let cookie = desktopCookie;
  let extraHeaders = {};
  const transport = async (path, { method, headers, body, signal }) => {
    const url = new URL(path, 'http://127.0.0.1:19387/');
    const route = routes.get(url.pathname);
    assert.equal(route?.kind, 'exact');
    const req = Object.assign(Readable.from(body ? [body] : []), {
      method, url: url.pathname, socket: { remoteAddress: '127.0.0.1', destroyed: false },
      headers: { ...headers, host: url.host, cookie, ...extraHeaders },
    });
    const admission = host.bail('webserver/authorize', {
      headers: req.headers, method, url, socket: req.socket, transport: 'http', signal,
    }, route.auth ?? 'required');
    if (admission.kind === 'deny') return new Response(null, { status: admission.status });
    let response;
    await route.handler(req, {
      writeHead(status, headers) { this.init = { status, headers }; },
      end(text) { response = new Response(text, this.init); },
    }, admission.peer);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response;
  };
  Client.installConnection(client, { interactions: 'answer', transport: { fetch: transport } });
  let rpc;
  await client.plugin({ inject: ['connection'], apply(ctx) { rpc = ctx.get('connection').rpc; } }).await();
  const call = (channel, method, payload = {}) => rpc.call(`/relay-codex-${channel}`, method, payload);

  assert.equal((await transport('/api/relay/codex/status', { method: 'GET' })).status, 200);
  const [status, canSwitch] = await Promise.allSettled([call('account', 'status'), call('account', 'switchStatus')]);
  assert.deepEqual([status, canSwitch].filter(item => item.status === 'rejected').map(item => item.reason.message), []);
  assert.equal(status.value.ok, true);
  assert.equal(status.value.value.account.type, 'apiKey');
  assert.deepEqual(canSwitch.value, { ok: true, value: { canSwitch: true } });
  assert.deepEqual(native, [['account/read', { refreshToken: false }], ['configRequirements/read', {}]]);
  const peer = scopedConnection.admit({ headers: { host: '127.0.0.1:19387', cookie } }).peer;
  assert.equal(peer.principal.kind, 'owner');
  assert.equal(peer.interactions, 'answer');
  assert.notEqual(peer.id, host.connection.browserPeer.id);
  assert.equal((await call('cli', 'read')).value.available, true);
  assert.equal((await call('network', 'detect')).ok, true);
  assert.equal((await call('maintenance', 'read')).ok, true);
  assert.equal((await call('workbench', 'status', { sessionId: 'local', tab: 'summary' })).ok, true);
  // Passing admission reaches the actual media DTO validator, never the filesystem.
  assert.equal((await call('media', 'restored')).error.code, 'INVALID_PATH');

  const reads = native.length;
  cookie = 'fixture=api';
  await assert.rejects(call('account', 'status'), /HTTP 403$/);
  cookie = '';
  await assert.rejects(call('account', 'status'), /HTTP 401$/);
  cookie = desktopCookie;
  extraHeaders = { origin: 'https://other.invalid' };
  await assert.rejects(call('account', 'status'), /HTTP 403$/);
  extraHeaders = { 'x-forwarded-for': '127.0.0.1' };
  await assert.rejects(call('account', 'switchStatus'), /HTTP 403$/);
  assert.equal(native.length, reads, 'rejected calls must not reach the native account');
});
