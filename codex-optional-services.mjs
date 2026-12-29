/**
 * App Server-dependent routes are an optional, reversible sub-state of plugin
 * activation. The status route and DSH settings survive a failed backend.
 * No routes are registered until runtime readiness AND all capabilities exist.
 */
export class CodexOptionalServices {
  constructor({ runtime, adapter, getAgent, register, logger = console }) {
    this.runtime = runtime;
    this.adapter = adapter;
    this.getAgent = getAgent;
    this.register = register;
    this.logger = logger;
    this.state = "waiting";
    this.active = [];
    this.disposed = false;
    this.pending = Promise.resolve();
    this.loggedFailure = null;
    this.unsubscribers = [];
  }

  start() {
    const listen = (subscribe) => {
      if (typeof subscribe !== "function") return;
      const unsubscribe = subscribe(() => { void this.reconcile(); });
      if (typeof unsubscribe === "function") this.unsubscribers.push(unsubscribe);
    };
    listen(this.runtime?.subscribeStatus?.bind(this.runtime));
    listen(this.runtime?.subscribeReload?.bind(this.runtime));
    if (typeof this.runtime?.whenReady === "function") {
      // The execution plugin owns and logs the startup failure. Do not turn
      // that rejection into a second activation error or a second error log.
      void Promise.resolve().then(() => this.runtime.whenReady())
        .then(() => this.reconcile(), () => this.reconcile());
    }
    void this.reconcile();
    return () => this.dispose();
  }

  reconcile() {
    this.pending = this.pending.then(() => this.#transition()).catch(error => {
      this.state = "degraded";
      this.#logOnce("CODEX_OPTIONAL_ROUTE_FAILED", error?.message ?? "route transition failed");
    });
    return this.pending;
  }

  async #transition() {
    if (this.disposed) return;
    const status = this.runtime?.status?.();
    if (status?.state !== "connected") {
      await this.#unregister();
      this.state = "degraded";
      return;
    }
    if (this.active.length > 0) return;
    const missing = [
      typeof this.runtime?.request === "function" ? null : "runtime.request",
      typeof this.adapter?.servesAgent === "function" ? null : "bindingAdapter.servesAgent",
      typeof this.getAgent === "function" ? null : "agentLookup",
      Array.isArray(this.register) && this.register.every(route => typeof route === "function")
        ? null : "route registration callbacks",
    ].filter(Boolean);
    if (missing.length > 0) {
      this.state = "degraded";
      this.#logOnce("CODEX_OPTIONAL_DEPENDENCY_MISSING", missing.join(", "));
      return;
    }

    const staged = [];
    try {
      for (const register of this.register) {
        // Each registration is synchronous; on any failure roll back *all*
        // routes already staged, never leaving a half-registered service.
        const release = register({ runtime: this.runtime, adapter: this.adapter, getAgent: this.getAgent });
        if (typeof release !== "function") throw new TypeError("Optional Codex route did not return cleanup");
        staged.push(release);
      }
      if (this.disposed || this.runtime.status()?.state !== "connected") {
        await disposeRoutes(staged);
        this.state = "degraded";
        return;
      }
      this.active = staged;
      this.state = "ready";
      this.loggedFailure = null;
    } catch (cause) {
      await disposeRoutes(staged);
      this.state = "degraded";
      this.#logOnce("CODEX_OPTIONAL_ROUTE_FAILED", cause?.message ?? "route registration failed");
    }
  }

  async #unregister() {
    if (this.active.length === 0) return;
    const active = this.active;
    this.active = [];
    await disposeRoutes(active);
  }

  #logOnce(code, detail) {
    const text = `${code}: ${detail}. Codex-only controls are unavailable; other DSH modes remain active.`;
    if (this.loggedFailure === text) return;
    this.loggedFailure = text;
    this.logger.error?.(text);
  }

  async dispose() {
    if (this.disposed) return this.pending;
    this.disposed = true;
    for (const unsubscribe of this.unsubscribers.splice(0)) unsubscribe();
    await this.pending;
    await this.#unregister();
    this.state = "disposed";
  }
}

async function disposeRoutes(releases) {
  const errors = [];
  for (const release of [...releases].reverse()) {
    try { await release(); } catch (error) { errors.push(error); }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, "Optional Codex route cleanup failed");
}
