import { randomUUID } from "node:crypto";
import { allowsApiKey, apiKeyPolicy } from './codex-api-profile.mjs';
import { CodexQuotaReader } from "./codex-relay-quota.mjs";

const DEFAULT_TTL_MS = 10 * 60_000;
const POLL_MS = 2_000;

/** Host-owned login and account lifecycle. Never reads Codex credential files or exposes native IDs. */
export class CodexRelayAuth {
  constructor({ runtime, now = Date.now, flowTtlMs = DEFAULT_TTL_MS, onAccountChange } = {}) {
    if (typeof runtime?.request !== "function" || typeof runtime?.subscribeNotification !== "function"
      || typeof runtime?.status !== "function" || typeof runtime?.isNativeRuntime !== "function") {
      throw new TypeError("A native AppServer runtime with notification subscriptions is required");
    }
    this.runtime = runtime;
    // Settings owns a separate cache, using the same safe Linux quota reader.
    this.quotaReader = new CodexQuotaReader({ request: (method, params) => runtime.request(method, params), now });
    this.accountFence = randomUUID();
    this.onAccountChange = typeof onAccountChange === "function" ? onAccountChange : () => {};
    this.now = now;
    this.flowTtlMs = flowTtlMs;
    this.flow = null;
    this.account = null;
    this.allowedMethods = [];
    this.state = "idle";
    this.epoch = 0;
    this.identity = this.#identity();
    this.busy = false;
    this.disposed = false;
    this.lastReadAt = -Infinity;
    this.reading = null;
    this.rateLimitsRevision = 0;
    // This is metadata supplied by the host, never a speculative AppServer probe.
    this.nativeSessionsSupported = hasNativeSessionCapability(runtime.accountCapabilities);
    this.unsubscribers = [];
    const notificationRelease = runtime.subscribeNotification((message, params) => {
      void this.#notification(typeof message === "string" ? { method: message, params } : message);
    });
    if (typeof notificationRelease === "function") this.unsubscribers.push(notificationRelease);
    if (typeof runtime.subscribeReload === "function") {
      const reloadRelease = runtime.subscribeReload(() => { this.#resetRuntime(); });
      if (typeof reloadRelease === "function") this.unsubscribers.push(reloadRelease);
    }
  }

  #invalidateAccount() {
    // Synchronous generation invalidation, before awaits, rejects late quota data.
    this.apiStamp = null;
    this.accountFence = randomUUID();
    this.quotaReader.invalidate({ fresh: true });
    try { this.onAccountChange(); } catch { /* Cache observers never alter native auth. */ }
  }

  #identity() {
    const status = this.runtime.status();
    return status?.changedAt ?? JSON.stringify({ state: status?.state, runtime: status?.runtime ?? null });
  }

  #available() {
    return !this.disposed && this.runtime.isNativeRuntime() === true
      && this.runtime.status()?.state === "connected";
  }

  #checkRuntime() {
    const identity = this.#identity();
    if (identity !== this.identity || !this.#available()) this.#resetRuntime(identity);
  }

  #resetRuntime(identity = this.#identity()) {
    const oldFlow = this.flow;
    const sameRuntime = identity === this.identity && this.#available();
    this.epoch++;
    this.#invalidateAccount();
    this.identity = identity;
    this.flow = null;
    this.account = null;
    this.allowedMethods = [];
    this.lastReadAt = -Infinity;
    this.reading = null;
    this.rateLimitsRevision = 0;
    this.nativeSessionsSupported = hasNativeSessionCapability(this.runtime.accountCapabilities);
    this.state = "idle";
    if (oldFlow?.loginId && sameRuntime) void this.#cancelAndRelease(oldFlow);
    else this.#releasePendingFlow(oldFlow);
  }

  async #cancelAndRelease(flow) {
    // Keep queued settings reloads blocked until the native cancellation settles,
    // including expiry/disposal arriving before login/start has finished.
    if (flow.cancelPromise) return flow.cancelPromise;
    flow.canceling = true;
    flow.cancelPromise = (async () => {
      try { await this.runtime.request("account/login/cancel", { loginId: flow.loginId }); }
      catch { /* Best effort; native errors never cross the account boundary. */ }
      finally { flow.canceling = false; this.#releasePendingFlow(flow); }
    })();
    return flow.cancelPromise;
  }

  #releasePendingFlow(flow) {
    if (flow?.starting || flow?.canceling) { flow.releaseRequested = true; return; }
    const release = flow?.reloadRelease;
    if (flow?.expiryTimer) clearTimeout(flow.expiryTimer);
    if (flow) { flow.reloadRelease = null; flow.expiryTimer = null; }
    if (typeof release !== "function") return;
    try { release(); } catch { /* Host cleanup must not affect native flow cleanup. */ }
  }

  #expire() {
    if (!this.flow || this.now() - this.flow.startedAt < this.flowTtlMs) return;
    const old = this.flow;
    this.flow = null;
    this.state = "failed";
    if (old.loginId && this.#available() && this.#identity() === old.identity) void this.#cancelAndRelease(old);
    else this.#releasePendingFlow(old);
  }

  #snapshot() {
    const flow = this.flow;
    const pending = flow?.pending ? {
      flowId: flow.flowId, method: flow.method,
      ...(flow.method === "browser" ? { authUrl: flow.authUrl } : {
        verificationUrl: flow.verificationUrl, userCode: flow.userCode,
      }),
    } : null;
    return {
      available: this.#available(), signedIn: !flow && this.account?.type === "chatgpt",
      account: this.account,
      canRefresh: this.#available() && !flow && this.account?.type === "chatgpt"
        && !this.runtime.isApiKeyProfile?.(),
      canLogout: this.#available() && !flow && this.account !== null && !this.runtime.isApiKeyProfile?.(),
      allowedMethods: this.runtime.isApiKeyProfile?.() ? [] : [...this.allowedMethods], pending,
      accountBusy: this.busy || this.runtime.isReloadSafe?.() === false,
      state: pending ? "pending" : this.account?.type === "chatgpt" ? "signedIn" : this.state,
      // Codex AppServer 0.156.1 does not advertise an account-session RPC. Even
      // when a future host explicitly advertises it, this boundary does not list,
      // switch, or remove sessions until a dedicated safe implementation exists.
      nativeSessions: { supported: this.nativeSessionsSupported, sessions: [] },
      // Notification payloads are deliberately discarded. This is only a signal
      // for a UI-owned quota reader to invalidate its own cached display.
      rateLimitsRevision: this.rateLimitsRevision,
      // Opaque local state-domain fence; never a native account/runtime identifier.
      accountFence: this.accountFence,
    };
  }

  async #readAccount({ force = false, refreshToken = false } = {}) {
    if (!this.#available()) return;
    if (this.reading) {
      await this.reading;
      if (force) return this.#readAccount({ force: true, refreshToken });
      return;
    }
    if (!force && !refreshToken && this.flow && this.now() - this.lastReadAt < POLL_MS) return;
    const epoch = this.epoch;
    const identity = this.identity;
    this.lastReadAt = this.now();
    const promise = (async () => {
      const [accountResult, requirementsResult] = await Promise.all([
        this.runtime.request("account/read", { refreshToken: refreshToken === true }),
        this.runtime.request("configRequirements/read", {}),
      ]);
      if (this.disposed || epoch !== this.epoch || identity !== this.#identity() || !this.#available()) return;
      this.confirmedEmpty = accountResult?.account === null;
      const account = sanitizeAccount(accountResult?.account);
      if (JSON.stringify(account) !== JSON.stringify(this.account)) this.#invalidateAccount();
      this.account = account;
      const allowed = requirementsResult?.requirements?.allowedLoginMethods;
      this.allowedMethods = requirementsResult?.requirements === null || allowed === undefined
        ? ["browser", "deviceCode"] : Array.isArray(allowed) && allowed.includes("chatgpt")
          ? ["browser", "deviceCode"] : [];
      if (this.flow?.completed && this.account?.type === "chatgpt") {
        const completedFlow = this.flow;
        this.flow = null;
        this.#releasePendingFlow(completedFlow);
        this.state = "signedIn";
      } else if (!this.flow && this.account?.type === "chatgpt") this.state = "signedIn";
      else if (!this.flow && this.state === "signedIn") this.state = "idle";
    })();
    this.reading = promise;
    try { await promise; }
    finally { if (this.reading === promise) this.reading = null; }
  }

  // State-domain changes depend on actual operations, not an account/read
  // response. A broken or unavailable CLI must not strand the user on a profile.
  canSwitch() {
    this.#expire();
    return !this.disposed && !this.busy && !this.flow && this.runtime.isReloadSafe?.() === true;
  }

  async read(retryFence = true) {
    this.#checkRuntime();
    this.#expire();
    if (!this.#available()) return this.#snapshot();
    // A failed/queued switch may still own the old app-server. Preserve its
    // locks but do not wait on or project that account to the requested domain.
    if (this.runtime.status()?.selectionPending === true && !this.flow) {
      return { ...this.#snapshot(), available: false, signedIn: false, state: 'idle', account: null,
        canRefresh: false, canLogout: false, allowedMethods: [] };
    }
    try { await this.#readAccount(); }
    catch { throw authError("CODEX_AUTH_UNAVAILABLE", "Linux Codex authentication is unavailable.", 503); }
    this.#checkRuntime();
    this.#expire();
    const snapshot = this.#snapshot();
    if (!snapshot.available || this.flow || this.busy || typeof this.runtime.isApiKeyProfileSafe !== 'function'
      || this.runtime.isApiKeyProfile?.() === false) return snapshot;
    const mode = snapshot.account?.type === 'apiKey' ? 'disconnect' : 'login';
    // A read-only view is independent of turn safety. Only metadata is probed
    // here; never open auth.json as a side effect of status or notification.
    let canRevealApiKey = false;
    if (mode === 'disconnect' && this.runtime.isApiKeyProfile?.() === true && this.runtime.apiKeyStamp) {
      let stamp = null;
      try { stamp = await this.runtime.apiKeyStamp(); } catch { /* unavailable */ }
      if (snapshot.accountFence === this.accountFence && !this.busy && !this.flow) {
        if (this.apiStamp && stamp !== this.apiStamp) this.#invalidateAccount();
        this.apiStamp = stamp;
        canRevealApiKey = !!stamp && typeof this.runtime.revealApiKey === 'function';
      }
    }
    const ready = await this.#keyReady(mode, snapshot.accountFence);
    if (snapshot.accountFence === this.accountFence && !this.busy && !this.flow && this.#available()) {
      return { ...this.#snapshot(), canRevealApiKey, canLoginApiKey: ready && mode === 'login',
        canDisconnectApiKey: ready && mode === 'disconnect' && (!this.runtime.apiKeyStamp || !!this.apiStamp) };
    }
    // account/updated may straddle the first post-login read. Retry only
    // the status probe, never a credential mutation.
    if (retryFence && !this.busy && !this.flow && snapshot.accountFence !== this.accountFence) return this.read(false);
    return this.#snapshot();
  }

  async #keyReady(mode, fence) {
    try {
      if (!this.#available() || this.flow || fence !== this.accountFence || typeof this.runtime.acquireReloadLock !== 'function'
        || typeof this.runtime.isOperationSafe !== 'function' || !await this.#isReloadSafe()
        || await this.runtime.isApiKeyProfileSafe(mode) !== true) return false;
      const [config, requirements, account] = await Promise.all([
        this.runtime.request('config/read', { includeLayers: false }),
        this.runtime.request('configRequirements/read', {}),
        this.runtime.request('account/read', { refreshToken: false }),
      ]);
      return (mode === 'login' ? this.account === null && allowsApiKey(account, requirements, config?.config)
        : this.account?.type === 'apiKey' && account?.account?.type === 'apiKey')
        && await this.#isReloadSafe() && fence === this.accountFence && !this.flow && this.#available()
        && this.identity === this.#identity();
    } catch { return false; }
  }

  async revealApiKey({ confirm, accountFence } = {}, checkOwner) {
    this.#checkRuntime();
    const stamp = this.apiStamp;
    const fence = () => {
      checkOwner();
      if (confirm !== true || !stamp || stamp !== this.apiStamp || this.busy || this.flow || !this.#available()
        || this.accountFence !== accountFence || this.identity !== this.#identity()
        || this.runtime.isApiKeyProfile?.() !== true || this.account?.type !== 'apiKey') throw changedError();
    };
    fence();
    // A read lease blocks transitions/deletion, not a concurrent native turn.
    const release = this.runtime.acquireReloadLock('codex-auth-reveal');
    try {
      const [account, requirements, config] = await Promise.all([
        this.runtime.request('account/read', { refreshToken: false }),
        this.runtime.request('configRequirements/read', {}),
        this.runtime.request('config/read', { includeLayers: false }),
      ]);
      fence();
      if (account?.account?.type !== 'apiKey' || account.requiresOpenaiAuth !== true
        || !apiKeyPolicy(requirements, config?.config)) throw changedError();
      const apiKey = await this.runtime.revealApiKey(stamp, fence);
      fence();
      return apiKey;
    } catch { throw changedError(); }
    finally { release(); }
  }

  apiKey({ apiKey, accountFence } = {}) {
    if (typeof apiKey !== 'string' || !/^sk-[A-Za-z0-9_-]{20,500}$/.test(apiKey)) {
      throw authError('CODEX_AUTH_INPUT_INVALID', 'Invalid OpenAI API key format.', 400);
    }
    return this.#changeKey('login', accountFence, apiKey);
  }

  disconnectApiKey({ confirm, accountFence } = {}) {
    if (confirm !== true) throw authError('CODEX_AUTH_INPUT_INVALID', 'Confirmation required.', 400);
    return this.#changeKey('disconnect', accountFence);
  }

  async #changeKey(mode, fence, key) {
    this.#checkRuntime();
    this.#expire();
    if (this.busy || this.flow) throw authError('CODEX_AUTH_BUSY', 'Account busy.', 409);
    if (this.accountFence !== fence || !this.#available()) throw changedError();
    const release = this.#acquireOperationLock('codex-auth-api-key');
    this.busy = true;
    const epoch = this.epoch;
    try {
      if (!await this.#keyReady(mode, fence) || epoch !== this.epoch || fence !== this.accountFence) throw changedError();
      const login = mode === 'login';
      if (!login && this.runtime.apiKeyStamp && (!this.apiStamp || this.apiStamp !== await this.runtime.apiKeyStamp()
        || fence !== this.accountFence)) throw changedError();
      this.#invalidateAccount();
      try {
        const result = login ? await this.runtime.request('account/login/start', { type: 'apiKey', apiKey: key })
          : await this.runtime.request('account/logout', null);
        key = undefined;
        if (login && result?.type !== 'apiKey') throw changedError();
        await this.#readAccount({ force: true });
        if (epoch !== this.epoch || this.identity !== this.#identity() || !this.#available()
          || (login ? this.account?.type !== 'apiKey' : !this.confirmedEmpty)) throw changedError();
        this.#invalidateAccount();
        return this.#snapshot();
      } catch {
        // Never propagate native error codes, error data, a login result or an
        // unconfirmed account. No automatic retries or compensating logout.
        throw authError(login ? 'CODEX_AUTH_LOGIN_FAILED' : 'CODEX_AUTH_LOGOUT_FAILED', 'Account change not confirmed.', 502);
      }
    } finally { this.busy = false; release(); }
  }

  /** User-triggered quota read: no login, token refresh, model or Turn RPC. */
  async quota({ accountFence } = {}) {
    if (typeof accountFence !== "string" || !accountFence || accountFence.length > 128) {
      throw authError("CODEX_AUTH_INPUT_INVALID", "An account fence is required.", 400);
    }
    const snapshot = await this.read();
    if (accountFence !== this.accountFence) throw changedError();
    // API-key profiles never expose ChatGPT quota; never issue the rate-limit RPC.
    if (!snapshot.available || !snapshot.signedIn || this.runtime.isApiKeyProfile?.()
      || this.busy || this.flow) {
      return { snapshot, quota: { available: false } };
    }
    // Explicit refresh must not display an old TTL/backoff cache. The reader's
    // generation guard keeps an earlier request from filling this new cache.
    this.quotaReader.invalidate({ fresh: true });
    const quota = await this.quotaReader.read();
    this.#checkRuntime();
    if (accountFence !== this.accountFence || !this.#available() || this.busy || this.flow) {
      return { snapshot: this.#snapshot(), quota: { available: false } };
    }
    return { snapshot: this.#snapshot(), quota };
  }

  /** Explicit, user-confirmed token refresh. GET and notifications always use refreshToken:false. */
  async refresh({ refreshToken } = {}) {
    if (refreshToken !== true) {
      throw authError("CODEX_AUTH_INPUT_INVALID", "An explicit refreshToken confirmation is required.", 400);
    }
    this.#checkRuntime();
    this.#expire();
    // The dedicated API-key profile never supports ChatGPT token refresh, even
    // if a stale or manually created ChatGPT login is found inside it.
    if (this.runtime.isApiKeyProfile?.()) {
      throw authError("CODEX_AUTH_REFRESH_DENIED", "ChatGPT token refresh is unavailable for API-key profiles.", 409);
    }
    if (!this.#available()) throw authError("CODEX_AUTH_WSL_REQUIRED", "Connect native WSL Codex before refreshing.", 503);
    if (this.busy || this.flow) throw authError("CODEX_AUTH_BUSY", "Codex is busy; retry after the active operation finishes.", 409);
    const releaseReloadLock = this.#acquireOperationLock("codex-auth-refresh");
    this.busy = true;
    try {
      // Validate the account without refreshing a credential before using the
      // destructive credential-refresh flag. An API-key account is never
      // refreshed through this route.
      try { await this.#readAccount({ force: true, refreshToken: false }); }
      catch { throw authError("CODEX_AUTH_UNAVAILABLE", "Linux Codex authentication is unavailable.", 503); }
      if (!this.#available() || this.account?.type !== "chatgpt") {
        throw authError("CODEX_AUTH_REFRESH_DENIED", "Only a signed-in ChatGPT account can be refreshed.", 409);
      }
      this.#invalidateAccount();
      try { await this.#readAccount({ force: true, refreshToken: true }); }
      catch { throw authError("CODEX_AUTH_UNAVAILABLE", "Linux Codex authentication is unavailable.", 503); }
      this.#checkRuntime();
      return this.#snapshot();
    } finally {
      this.#invalidateAccount();
      releaseReloadLock();
      this.busy = false;
    }
  }

  /** Explicit, user-confirmed global native logout. It never cancels a DSH turn. */
  async logout({ confirm } = {}) {
    if (confirm !== true) {
      throw authError("CODEX_AUTH_INPUT_INVALID", "An explicit logout confirmation is required.", 400);
    }
    this.#checkRuntime();
    this.#expire();
    if (!this.#available()) throw authError("CODEX_AUTH_WSL_REQUIRED", "Connect native WSL Codex before signing out.", 503);
    // A pending native login must be explicitly canceled first; logout never
    // races the native login lifecycle or sends an unknown login identifier.
    if (this.busy || this.flow) throw authError("CODEX_AUTH_BUSY", "Codex is busy; cancel the pending sign-in first.", 409);
    if (this.runtime.isApiKeyProfile?.()) throw changedError();
    const releaseReloadLock = this.#acquireOperationLock("codex-auth-logout");
    this.busy = true;
    try {
      if (!(await this.#isReloadSafe())) {
        throw authError("CODEX_AUTH_BUSY", "Codex is busy; wait for the active turn before signing out.", 409);
      }
      try {
        if (!this.#available()) throw authError("CODEX_AUTH_WSL_REQUIRED", "Connect native WSL Codex before signing out.", 503);
        this.#invalidateAccount();
        await this.runtime.request("account/logout", null);
        this.#invalidateAccount();
      } catch (cause) {
        if (cause?.code) throw cause;
        throw authError("CODEX_AUTH_LOGOUT_FAILED", "Linux Codex could not sign out.", 502);
      }
      // Logout is global in AppServer. Do not trust its response body: clear all
      // local account/quota invalidations, then confirm with non-refresh reads.
      this.account = null;
      this.allowedMethods = [];
      this.lastReadAt = -Infinity;
      this.rateLimitsRevision = 0;
      this.state = "idle";
      try { await this.#readAccount({ force: true, refreshToken: false }); }
      catch { throw authError("CODEX_AUTH_UNAVAILABLE", "Linux Codex authentication is unavailable.", 503); }
      this.#checkRuntime();
      return this.#snapshot();
    } finally { this.busy = false; releaseReloadLock(); }
  }

  #acquireOperationLock(reason) {
    if (typeof this.runtime.acquireReloadLock !== "function") return () => {};
    try {
      const release = this.runtime.acquireReloadLock(reason);
      return typeof release === "function" ? release : () => {};
    } catch { throw authError("CODEX_AUTH_BUSY", "Codex settings are changing; retry after the active operation finishes.", 409); }
  }

  async #isReloadSafe() {
    const check = typeof this.runtime.isOperationSafe === "function"
      ? this.runtime.isOperationSafe : this.runtime.isReloadSafe;
    if (typeof check !== "function") return true;
    try { return (await check.call(this.runtime)) === true; }
    catch { return false; }
  }

  async start({ method } = {}) {
    if (method !== "browser" && method !== "deviceCode") {
      throw authError("CODEX_AUTH_INPUT_INVALID", "Choose browser or deviceCode sign-in.", 400);
    }
    this.#checkRuntime();
    this.#expire();
    if (!this.#available()) throw authError("CODEX_AUTH_WSL_REQUIRED", "Connect native WSL Codex before signing in.", 503);
    if (this.busy || this.flow) throw authError("CODEX_AUTH_BUSY", "A Codex sign-in is already pending.", 409);
    if (this.runtime.isApiKeyProfile?.()) throw changedError();
    const releaseReloadLock = this.#acquireOperationLock("codex-auth-login");
    this.busy = true;
    const epoch = this.epoch;
    const identity = this.identity;
    const flow = { flowId: randomUUID(), method, startedAt: this.now(), identity,
      loginId: null, pending: false, early: [], reloadRelease: releaseReloadLock, expiryTimer: null,
      starting: true, releaseRequested: false };
    try {
      try { await this.#readAccount({ force: true }); }
      catch { throw authError("CODEX_AUTH_UNAVAILABLE", "Linux Codex authentication is unavailable.", 503); }
      if (epoch !== this.epoch || identity !== this.#identity() || !this.#available()) throw changedError();
      if (this.account?.type === "chatgpt") throw authError("CODEX_AUTH_ALREADY_SIGNED_IN", "ChatGPT is already signed in.", 409);
      if (this.account?.type === "apiKey") throw authError("CODEX_AUTH_API_KEY_ACTIVE", "An API-key account is active; switch accounts explicitly in Codex CLI.", 409);
      if (!this.allowedMethods.includes(method)) throw authError("CODEX_AUTH_METHOD_DENIED", "ChatGPT login is restricted by Codex configuration.", 403);
      this.flow = flow; // Capture completion arriving before the start response.
      let result;
      try {
        result = await this.runtime.request("account/login/start", {
          type: method === "browser" ? "chatgpt" : "chatgptDeviceCode",
        });
      } catch { throw authError("CODEX_AUTH_LOGIN_FAILED", "Linux Codex could not start sign-in.", 502); }
      if (typeof result?.loginId === "string" && result.loginId) flow.loginId = result.loginId;
      if (epoch !== this.epoch || identity !== this.#identity() || !this.#available()) throw changedError();
      const expectedType = method === "browser" ? "chatgpt" : "chatgptDeviceCode";
      if (result?.type !== expectedType || typeof result.loginId !== "string" || !result.loginId) {
        throw authError("CODEX_AUTH_LOGIN_FAILED", "Linux Codex returned an invalid sign-in response.", 502);
      }
      flow.loginId = result.loginId;
      if (method === "browser") {
        flow.authUrl = safeUrl(result.authUrl);
        if (!flow.authUrl) throw authError("CODEX_AUTH_LOGIN_FAILED", "Linux Codex returned an unsafe sign-in URL.", 502);
      } else {
        flow.verificationUrl = safeUrl(result.verificationUrl);
        flow.userCode = safeCode(result.userCode);
        if (!flow.verificationUrl || !flow.userCode) {
          throw authError("CODEX_AUTH_LOGIN_FAILED", "Linux Codex returned invalid device-code instructions.", 502);
        }
      }
      flow.pending = true;
      flow.expiryTimer = setTimeout(() => { this.#checkRuntime(); this.#expire(); },
        Math.max(1, this.flowTtlMs - (this.now() - flow.startedAt)));
      flow.expiryTimer.unref?.();
      this.state = "pending";
      this.#expire();
      for (const completion of flow.early) {
        if (this.flow !== flow) break;
        await this.#complete(flow, completion);
      }
      flow.early = [];
      return this.#snapshot();
    } catch (error) {
      if (this.flow === flow) {
        this.flow = null;
        this.state = "failed";
      }
      if (flow.loginId && identity === this.#identity()) await this.#cancelAndRelease(flow);
      else this.#releasePendingFlow(flow);
      throw error;
    } finally {
      flow.starting = false;
      if (flow.releaseRequested || this.flow !== flow) this.#releasePendingFlow(flow);
      this.busy = false;
    }
  }

  async cancel({ flowId } = {}) {
    if (typeof flowId !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(flowId)) {
      throw authError("CODEX_AUTH_INPUT_INVALID", "A valid flowId is required.", 400);
    }
    this.#checkRuntime();
    this.#expire();
    if (!this.flow || this.flow.flowId !== flowId || !this.flow.pending) {
      throw authError("CODEX_AUTH_FLOW_NOT_FOUND", "This sign-in is no longer pending.", 404);
    }
    const flow = this.flow;
    this.flow = null;
    this.state = "canceled";
    this.busy = true;
    try {
      if (flow.loginId && this.#available() && flow.identity === this.#identity()) await this.#cancelAndRelease(flow);
      else this.#releasePendingFlow(flow);
      return this.#snapshot();
    } finally { this.busy = false; }
  }

  async #notification(message) {
    if (this.disposed || !message || typeof message !== "object") return;
    this.#checkRuntime();
    this.#expire();
    if (!this.#available()) return;
    if (message.method === "account/rateLimits/updated") {
      // Do not retain or surface notification params: they may contain account
      // data. The monotonically changing local number is enough for a UI cache.
      this.quotaReader.invalidate();
      this.rateLimitsRevision = this.rateLimitsRevision >= Number.MAX_SAFE_INTEGER ? 1 : this.rateLimitsRevision + 1;
      return;
    }
    if (message.method === "account/updated") {
      this.#invalidateAccount();
      // AppServer gives no safe account snapshot in this notification. Invalidate
      // the bounded GET cache and re-read with refreshToken:false instead.
      this.lastReadAt = -Infinity;
      try { await this.#readAccount({ force: true, refreshToken: false }); }
      catch { /* A later GET retries and maps the native failure safely. */ }
      finally { this.#invalidateAccount(); }
      return;
    }
    const flow = this.flow;
    if (!flow || flow.identity !== this.#identity()) return;
    if (message.method !== "account/login/completed") return;
    const params = message.params;
    if (!params || typeof params !== "object") return;
    if (!flow.loginId) {
      if (flow.early.length < 8) flow.early.push(params);
      return;
    }
    await this.#complete(flow, params);
  }

  async #complete(flow, params) {
    if (this.flow !== flow || params.loginId !== flow.loginId || !flow.pending) return;
    if (params.success !== true) {
      this.flow = null;
      this.#releasePendingFlow(flow);
      this.state = "failed";
      return;
    }
    flow.completed = true;
    this.#invalidateAccount();
    try {
      await this.#readAccount({ force: true });
      // If the native account is not yet ready, keep pending until a bounded
      // GET observes a freshly authenticated account. Never infer success from
      // requiresOpenaiAuth or an account/updated notification alone.
    } catch { /* Poll again on the next GET; never trust success without account/read. */ }
  }

  async dispose() {
    if (this.disposed) return;
    const flow = this.flow;
    const canCancel = !!flow?.loginId && this.#available() && flow.identity === this.#identity();
    this.disposed = true;
    this.#invalidateAccount();
    this.epoch++;
    this.flow = null;
    for (const unsubscribe of this.unsubscribers.splice(0)) unsubscribe();
    if (canCancel) await this.#cancelAndRelease(flow);
    else this.#releasePendingFlow(flow);
  }
}

function hasNativeSessionCapability(capabilities) {
  // Only honor explicit host metadata. This must not turn into an AppServer
  // discovery request: 0.156.1 has no accountSession/* RPC to probe.
  if (!capabilities || typeof capabilities !== "object") return false;
  if (capabilities.nativeSessions === true) return true;
  const methods = Array.isArray(capabilities) ? capabilities : capabilities.supportedMethods;
  return Array.isArray(methods) && methods.includes("accountSession/read");
}

function sanitizeAccount(account) {
  if (account?.type === "apiKey") return { type: "apiKey" };
  if (account?.type !== "chatgpt") return null;
  const value = { type: "chatgpt" };
  if (typeof account.email === "string" && /^[^\s<>"'@\p{Cc}]+@[^\s<>"'@\p{Cc}]+\.[^\s<>"'@\p{Cc}]+$/u.test(account.email)
    && account.email.length <= 254) value.email = account.email;
  if (typeof account.planType === "string" && /^[\w .-]{1,64}$/.test(account.planType)) value.planType = account.planType;
  return value;
}

function safeUrl(value) {
  if (typeof value !== "string" || value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.hash) return null;
    if (url.protocol === "https:") return url.href;
    if (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return url.href;
  } catch { /* not a URL */ }
  return null;
}
function safeCode(value) {
  return typeof value === "string" && /^[A-Za-z0-9-]{1,64}$/.test(value) ? value : null;
}
function authError(code, message, statusCode) {
  return Object.assign(new Error(message), { code, statusCode });
}
function changedError() {
  return authError("CODEX_AUTH_RUNTIME_CHANGED", "The Linux Codex runtime changed; retry sign-in.", 409);
}
