import { modelDisplayName } from './model-display-name.mjs';
import { catalogEffortIds } from './codex-catalog-refresh.mjs';
/** Explicit user actions only: native Codex config/read and allowlisted config/batchWrite. */
export class CodexCliSettings {
  constructor({ runtime }) {
    if (!runtime?.request || !runtime?.listModels) throw new TypeError("Codex runtime is required");
    this.runtime = runtime;
    this.pending = false;
  }

  async read() {
    if (this.runtime.isNativeRuntime?.() !== true) return { available: false };
    try {
      const fence = this.runtime.settingsFence?.() ?? (() => {});
      fence();
      const result = await this.runtime.request("config/read", { includeLayers: false });
      fence();
      const models = this.runtime.listModels();
      const config = result?.config;
      if (!config || !Array.isArray(models)) return { available: false };
      const runtime = this.runtime.status()?.runtime ?? {};
      return {
        available: true,
        ...(this.runtime.isApiKeyProfile?.() ? { apiProfile: true, catalog: this.runtime.apiCatalog?.() ?? null } : {}),
        runtime: {
          distribution: stringOrNull(runtime.distribution),
          version: stringOrNull(runtime.version),
          executable: stringOrNull(runtime.path),
          linuxHome: stringOrNull(runtime.linuxHome),
          codexHome: stringOrNull(runtime.codexHome),
        },
        config: {
          model: stringOrNull(config.model),
          effort: stringOrNull(config.model_reasoning_effort),
          serviceTier: stringOrNull(config.service_tier),
          contextWindow: positiveSafeIntegerOrNull(config.model_context_window),
          autoCompactTokenLimit: positiveSafeIntegerOrNull(config.model_auto_compact_token_limit),
          autoCompactScope: ["total", "body_after_prefix"].includes(config.model_auto_compact_token_limit_scope)
            ? config.model_auto_compact_token_limit_scope : null,
        },
        models: models.filter(model => typeof model?.id === "string" && model.id && model.hidden !== true).map(model => {
          const reasoningEfforts = catalogEffortIds(model);
          return {
            id: model.id,
            name: modelDisplayName(model),
            reasoningEfforts,
            defaultReasoningEffort: reasoningEfforts.includes(model.defaultReasoningEffort) ? model.defaultReasoningEffort : null,
            serviceTiers: (model.serviceTiers ?? [])
              .filter(tier => typeof tier?.id === "string" && tier.id)
              .map(tier => ({ id: tier.id, name: typeof tier.name === "string" ? tier.name : tier.id })),
          };
        }),
      };
    } catch {
      // Never expose config.toml, auth, instructions, endpoint URLs or raw RPC errors.
      return { available: false };
    }
  }

  async refreshModels() {
    if (this.runtime.isNativeRuntime?.() !== true || !this.runtime.refreshModels) {
      throw settingError("CODEX_CLI_UNAVAILABLE", "Native Codex catalog is unavailable.", 503);
    }
    if (this.pending) throw settingError("CODEX_CLI_WRITE_BUSY", "Wait for the current Codex operation.", 409);
    this.pending = true;
    try {
      const fence = this.runtime.settingsFence?.() ?? (() => {});
      fence();
      const catalog = await this.runtime.refreshModels();
      fence();
      const snapshot = await this.read();
      fence();
      if (!snapshot.available) throw settingError("CODEX_CLI_UNAVAILABLE", "Codex settings are unavailable.", 503);
      return { ...snapshot, catalog };
    } finally { this.pending = false; }
  }

  async write(changes) {
    if (this.runtime.isNativeRuntime?.() !== true) {
      throw settingError("CODEX_CLI_WSL_REQUIRED", "Connect native WSL Codex before editing its defaults.", 503);
    }
    if (!changes || typeof changes !== "object" || Array.isArray(changes)
      || Object.keys(changes).length === 0
      || Object.keys(changes).some(key => ![
        "model", "effort", "serviceTier", "contextWindow", "autoCompactTokenLimit", "autoCompactScope",
      ].includes(key))) {
      throw settingError("CODEX_CLI_INPUT_INVALID", "Only model, effort, tier and context defaults may be changed.", 400);
    }
    if (this.pending) throw settingError("CODEX_CLI_WRITE_BUSY", "Wait for the current Codex configuration write.", 409);
    this.pending = true;
    try {
      const fence = this.runtime.settingsFence?.() ?? (() => {});
      fence();
      const selectedConnection = this.runtime.status()?.changedAt;
      const snapshot = await this.read();
      if (!snapshot.available) throw settingError("CODEX_CLI_UNAVAILABLE", "Codex CLI configuration is unavailable.", 503);
      const selectedModel = Object.hasOwn(changes, "model") ? changes.model : snapshot.config.model;
      if (selectedModel !== null && (typeof selectedModel !== "string" || !selectedModel.trim())) {
        throw settingError("CODEX_CLI_INPUT_INVALID", "Model must be selected from Codex's catalog.", 400);
      }
      const model = snapshot.models.find(candidate => candidate.id === selectedModel)
        ?? snapshot.models.find(candidate => candidate.id === this.runtime.listModels().find(entry => entry.isDefault)?.id);
      if (selectedModel && !snapshot.models.some(candidate => candidate.id === selectedModel)) {
        throw settingError("CODEX_CLI_INPUT_INVALID", "Model must be selected from Codex's catalog.", 400);
      }
      // A model change must not carry an incompatible old effort/tier into
      // the new model. The user can explicitly pick supported values or reset.
      const switchingModel = selectedModel !== snapshot.config.model && selectedModel !== null;
      const effort = Object.hasOwn(changes, 'effort') ? changes.effort : switchingModel ? snapshot.config.effort : undefined;
      if (effort !== undefined && effort !== null
        && (typeof effort !== "string" || !model?.reasoningEfforts.includes(effort))) {
        throw settingError("CODEX_CLI_INPUT_INVALID", "The reasoning effort is unsupported by the selected model.", 400);
      }
      const tier = Object.hasOwn(changes, 'serviceTier') ? changes.serviceTier : switchingModel ? snapshot.config.serviceTier : undefined;
      if (tier !== undefined && tier !== null && tier !== "default"
        && (tier !== "priority" || !model?.serviceTiers.some(entry => entry.id === "priority"))) {
        throw settingError("CODEX_CLI_INPUT_INVALID", "The service tier is unsupported by the selected model.", 400);
      }
      for (const field of ["contextWindow", "autoCompactTokenLimit"]) {
        if (Object.hasOwn(changes, field) && changes[field] !== null
          && positiveSafeIntegerOrNull(changes[field]) !== changes[field]) {
          throw settingError("CODEX_CLI_INPUT_INVALID", `${field} must be a positive safe integer or null.`, 400);
        }
      }
      if (Object.hasOwn(changes, "autoCompactScope") && changes.autoCompactScope !== null
        && !["total", "body_after_prefix"].includes(changes.autoCompactScope)) {
        throw settingError("CODEX_CLI_INPUT_INVALID", "The auto-compact scope must be total or body_after_prefix.", 400);
      }
      const contextWindow = Object.hasOwn(changes, "contextWindow") ? changes.contextWindow : snapshot.config.contextWindow;
      const compactLimit = Object.hasOwn(changes, "autoCompactTokenLimit")
        ? changes.autoCompactTokenLimit : snapshot.config.autoCompactTokenLimit;
      if (contextWindow !== null && compactLimit !== null && compactLimit >= contextWindow) {
        throw settingError("CODEX_CLI_INPUT_INVALID", "Auto-compact threshold must be below the configured context window.", 400);
      }
      if (this.runtime.status()?.changedAt !== selectedConnection || this.runtime.isNativeRuntime?.() !== true) {
        throw settingError("CODEX_CLI_RUNTIME_CHANGED", "The Linux Codex runtime changed; reload its settings before saving.", 409);
      }
      const paths = {
        model: "model", effort: "model_reasoning_effort", serviceTier: "service_tier",
        contextWindow: "model_context_window", autoCompactTokenLimit: "model_auto_compact_token_limit",
        autoCompactScope: "model_auto_compact_token_limit_scope",
      };
      const edits = Object.entries(changes).map(([key, value]) => ({ keyPath: paths[key], value, mergeStrategy: "replace" }));
      let result;
      try {
        fence();
        result = await this.runtime.request("config/batchWrite", { edits, reloadUserConfig: false });
        fence();
      } catch (cause) {
        if (cause?.code === "CODEX_CLI_RUNTIME_CHANGED") throw cause;
        throw settingError("CODEX_CLI_WRITE_FAILED", "Linux Codex rejected this configuration change.", 502, cause);
      }
      if (result?.status === "okOverridden") {
        throw settingError("CODEX_CLI_OVERRIDDEN", "Codex saved the user default, but a higher-priority config layer overrides it.", 409);
      }
      if (result?.status !== "ok") {
        throw settingError("CODEX_CLI_WRITE_FAILED", "Linux Codex did not confirm the configuration change.", 502);
      }
      const updated = await this.read();
      fence();
      // A successful write RPC alone is not evidence that the effective CLI
      // settings accepted a new model or reasoning level.
      if (!updated.available || ['model', 'effort'].some(key => Object.hasOwn(changes, key)
        && changes[key] !== null && changes[key] !== updated.config[key])) {
        throw settingError("CODEX_CLI_OVERRIDDEN", "Codex did not confirm the selected default.", 409);
      }
      return updated;
    } finally { this.pending = false; }
  }
}

function stringOrNull(value) { return typeof value === "string" && value ? value : null; }
function positiveSafeIntegerOrNull(value) {
  if (typeof value === "bigint") return value > 0n && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : null;
  const parsed = typeof value === "string" && /^[1-9]\d*$/.test(value) ? Number(value) : value;
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}
function settingError(code, message, statusCode, cause) {
  const error = new Error(message, cause ? { cause } : undefined);
  error.code = code;
  error.statusCode = statusCode;
  return error;
}
