import { posix as posixPath } from "node:path";
import z from "@deepseek-ai/schemastery";
import { PluginHost } from "./internal/plugin-sdk.mjs";
import { CodexRuntimeController, createCodexExecutionPlugin } from "./plugin.mjs";
import { createDshCodexPlugin } from "./dsh-plugin.js";
import { isVolatile } from "@deepseek-ai/cosmokit";
import { DEFAULT_WSL_PROXY_URL, normalizeWslNetworkSettings } from "./codex-network-config.mjs";
export const name = "dsh-codex-relay-roy";
export const inject = [
  "agents", "approval", "attachments", "llm", "sessions", "sessionData", "sessionPersistence", "tools", "typert",
  "userQuestions", "webServer", "workspaceRegistry", "sessionTitle",
  // Cordis also checks the caller's scope when connection.admit() reads
  // this.authentication. The nested service is needed for owner rechecks.
  "connection", "connection:authentication",
];

export const CODEX_SETTINGS_NAMESPACE = "relay-codex-host";

const PROFILE_FIELDS = Object.freeze([
  "id", "name", "wslDistribution", "wslCodexExecutable", "wslCodexHome", "wslDefaultCwd",
]);
const PROFILE_ID = /^[a-z][a-z0-9-]{0,31}$/;
const CONTROL_CHARACTER = /[\0-\x1f\x7f-\x9f]/;

// Keep profile metadata declarative and serializable for official settings forms.
// Cross-profile validation runs on the complete detached Config candidate.
export const WSL_ACCOUNT_PROFILE_SCHEMA = z.object({
  id: z.string().pattern(PROFILE_ID).required(),
  name: z.string().min(1).max(64).required(),
  wslDistribution: z.string().required(),
  wslCodexExecutable: z.string().required(),
  wslCodexHome: z.string().required(),
  wslDefaultCwd: z.string().required(),
});

export const CODEX_SETTINGS_SCHEMA = z.object({
  codexCommand: z.string().default("wsl"),
  wslDistribution: z.string().default(""),
  wslCodexExecutable: z.string().default(""),
  wslCodexHome: z.string().default(""),
  wslDefaultCwd: z.string().default(""),
  wslProxyMode: z.union([z.const("inherit"), z.const("direct"), z.const("proxy")]).default("inherit"),
  wslProxyUrl: z.string().default(DEFAULT_WSL_PROXY_URL),
  wslAccountProfiles: z.array(WSL_ACCOUNT_PROFILE_SCHEMA).max(12).default([]),
  wslActiveAccountProfileId: z.string().default(""),
  // Preferences only. A stale/removed target never grants API access.
  wslSubscriptionProfileId: z.string().pattern(/^(?:[a-z][a-z0-9-]{0,31})?$/).default(""),
  wslApiProfileId: z.string().pattern(/^(?:[a-z][a-z0-9-]{0,31})?$/).default(""),
});

const LIVE_FIELDS = Object.freeze(Object.keys(CODEX_SETTINGS_SCHEMA.dict));
const hostSchema = z.object({
  ...Object.fromEntries(Object.entries(CODEX_SETTINGS_SCHEMA.dict).map(([key, schema]) => [key, schema.volatile()])),
  // These composition arguments retain their existing precedence and require an
  // ordinary Loader remount; unknown Host extension keys remain preserved.
  codex: z.object({}),
  codexArgs: z.array(z.string()).default(undefined), args: z.array(z.string()).default(undefined),
  codexRequestTimeoutMs: z.number().step(1).min(1), requestTimeoutMs: z.number().step(1).min(1),
  cwd: z.string(), codexLinkPath: z.string(), codexImportToken: z.string().role("secret"),
  codexExecutionGuidance: z.boolean(), codexExecutionMode: z.union([z.const("enhanced"), z.const("native")]),
});

/**
 * Transparent object-schema validation boundary. An outer transform would hide
 * the form and violate .2's fixed-path volatile rule. Keep all native metadata
 * intact while validating both direct parses and Loader's Standard Schema path
 * before any detached candidate references can be committed.
 */
export const Config = new Proxy(hostSchema, {
  apply(schema, receiver, args) {
    const candidate = Reflect.apply(schema, receiver, args);
    validateConfigCandidate(candidate);
    return candidate;
  },
  get(schema, key, receiver) {
    if (key !== "~standard") return Reflect.get(schema, key, receiver);
    const standard = schema["~standard"];
    return { ...standard, validate(value) {
      const parsed = standard.validate(value);
      if (parsed.issues) return parsed;
      try {
        validateConfigCandidate(parsed.value);
        return parsed;
      } catch (error) {
        return { issues: [{ message: error.message }] };
      }
    } };
  },
});

function currentValue(value) { return isVolatile(value) ? value.get() : value; }

function hostConfigSnapshot(config) {
  return Object.fromEntries(Object.entries(config).map(([key, value]) => [key, currentValue(value)]));
}

function validateConfigCandidate(config) {
  const host = hostConfigSnapshot(config);
  const runtime = runtimeConfigSnapshot(config);
  normalizeWslNetworkSettings(host);
  normalizeWslNetworkSettings(runtime);
  validateWslAccountSettings(host);
  validateWslAccountSettings(runtime);
}

function runtimeConfigSnapshot(config) {
  const current = hostConfigSnapshot(config);
  const nested = current.codex ?? {};
  return {
    ...current, ...nested,
    // A named configuration is owned by the live form. In particular, an
    // explicit empty id (default) must not revive a stale nested selection.
    ...(current.wslAccountProfiles?.length ? {
      wslActiveAccountProfileId: current.wslActiveAccountProfileId,
      wslAccountProfiles: current.wslAccountProfiles,
    } : {}),
    args: current.codexArgs ?? nested.args ?? current.args,
    requestTimeoutMs: current.codexRequestTimeoutMs ?? nested.requestTimeoutMs ?? current.requestTimeoutMs,
  };
}

export async function apply(ctx, config = {}) {
  // Direct compositions also parse Config; normal Loader activation already
  // supplies stable Volatile refs, which must never be replaced by a snapshot.
  const live = LIVE_FIELDS.every(key => isVolatile(config[key])) ? config : Config(config);
  const source = () => runtimeConfigSnapshot(live);
  const runtimeSelection = () => effectiveRuntimeSelection(source());
  const runtimeConfig = source();
  validateWslAccountSettings(runtimeConfig);
  const host = new PluginHost();
  const controller = new CodexRuntimeController(runtimeConfig);
  let disposed = false;
  let unregister;
  let requested = runtimeSelection();
  const release = ctx.effect(() => async () => {
    disposed = true;
    unregister?.();
    await host.dispose();
  }, "relay.codex()");
  try {
    unregister = ctx.on?.("loader/volatile-update", paths => {
      // Loader emits once AFTER every changed reference has been committed.
      if (disposed || !controller.started || !paths.some(path => LIVE_FIELDS.includes(path[0]))) return;
      const next = runtimeSelection();
      if (JSON.stringify(next) === JSON.stringify(requested)) return;
      requested = next;
      // Coalesce one event burst asynchronously. Do not await an earlier locked
      // reload here: the shared controller owns serialization/safety and must
      // receive newer desired selections (including reverting a queued switch).
      void Promise.resolve().then(async () => {
        if (!disposed && requested === next) await controller.reload(next);
      }).catch(() => {
        // Saved desired config is not evidence the native domain switched.
        // Runtime status remains authoritative; later edits may retry failure.
        if (requested === next) requested = null;
        if (!disposed) ctx.logger?.error?.("Relay Codex runtime reload failed; the requested connection is not confirmed.");
      });
    });
    // Desktop's current roster is shipped in its bundle. Activation performs no
    // preset/profile/auth filesystem writes or registration of a stale roster.
    await host.activate([
      createCodexExecutionPlugin({
        ...runtimeConfig, command: runtimeSelection(), controller, logger: ctx.logger,
        onReload: () => ctx.emit?.("llm/adapters-updated"),
      }),
      createDshCodexPlugin(ctx, runtimeConfig),
    ]);
  } catch (error) {
    await release();
    throw error;
  }
}

/**
 * Project the selected named WSL account into the native runtime fields.
 * Network settings remain global to that runtime, never account-profile items.
 */
export function effectiveRuntimeSelection(source = {}) {
  const profiles = source?.wslAccountProfiles;
  validateWslAccountSettings(source);
  if (profiles === undefined || Array.isArray(profiles) && profiles.length === 0) return legacyRuntimeSelection(source);
  const activeId = source.wslActiveAccountProfileId;
  // Saving an inactive profile must not sever the existing legacy runtime.
  // An empty active id explicitly retains that default state domain; only a
  // nonempty unknown id is a fail-closed configuration error.
  if (!activeId) return legacyRuntimeSelection(source);
  const profile = profiles.find((candidate) => candidate.id === activeId);
  if (!profile) {
    throw profileConfigurationError(
      "WSL_ACCOUNT_PROFILE_SELECTION_INVALID",
      "wslActiveAccountProfileId must name an existing WSL account profile; choose a configured profile before starting Codex.",
    );
  }
  return {
    codexCommand: "wsl",
    wslDistribution: profile.wslDistribution,
    wslCodexExecutable: profile.wslCodexExecutable,
    wslCodexHome: profile.wslCodexHome,
    // Only a positive, named selection can grant access to the key form.
    ...(profile.wslCodexHome.endsWith('/.codex-relay-api') && profile.wslCodexHome !== source.wslCodexHome
      ? { apiKeyProfileId: activeId } : {}),
    wslDefaultCwd: profile.wslDefaultCwd,
    ...normalizeWslNetworkSettings(source),
  };
}

/**
 * Host-only validation for requirements which cannot be represented by a
 * serializable Schemastery object schema (uniqueness and active selection).
 */
export function validateWslAccountSettings(source = {}) {
  const profiles = source?.wslAccountProfiles;
  if (profiles === undefined) {
    if (source.wslActiveAccountProfileId) throw profileConfigurationError(
      "WSL_ACCOUNT_PROFILE_SELECTION_INVALID", "wslActiveAccountProfileId must be empty when no WSL account profiles are configured.",
    );
    return;
  }
  if (!Array.isArray(profiles)) {
    throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", "wslAccountProfiles must be an array of WSL account profiles.");
  }
  if (profiles.length === 0) {
    if (source.wslActiveAccountProfileId !== undefined && source.wslActiveAccountProfileId !== "") {
      throw profileConfigurationError("WSL_ACCOUNT_PROFILE_SELECTION_INVALID",
        "wslActiveAccountProfileId must be empty when no WSL account profiles are configured.");
    }
    return;
  }
  if (profiles.length > 12) {
    throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", "wslAccountProfiles supports at most 12 profiles.");
  }

  const ids = new Set();
  const names = new Set();
  const locations = new Set();
  for (const [index, profile] of profiles.entries()) {
    validateWslAccountProfile(profile, index);
    const id = casefold(profile.id);
    const name = casefold(profile.name);
    const location = `${casefold(profile.wslDistribution.trim())}\0${casefold(normalizeLinuxPath(profile.wslCodexHome.trim()))}`;
    if (ids.has(id)) {
      throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `WSL account profile ${index + 1} duplicates an existing profile id.`);
    }
    if (names.has(name)) {
      throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `WSL account profile ${index + 1} duplicates an existing profile name.`);
    }
    if (locations.has(location)) {
      throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `WSL account profile ${index + 1} duplicates another profile's WSL distribution and CODEX_HOME.`);
    }
    ids.add(id);
    names.add(name);
    locations.add(location);
  }

  const activeId = source.wslActiveAccountProfileId;
  if (typeof activeId !== "string" || activeId && (!PROFILE_ID.test(activeId) || !profiles.some((profile) => profile.id === activeId))) {
    throw profileConfigurationError(
      "WSL_ACCOUNT_PROFILE_SELECTION_INVALID",
      "wslActiveAccountProfileId must be empty for the legacy state domain or name an existing WSL account profile.",
    );
  }
}

function legacyRuntimeSelection(source) {
  return {
    codexCommand: nonBlank(source?.codexCommand) ?? "wsl",
    wslDistribution: source?.wslDistribution ?? "",
    wslCodexExecutable: source?.wslCodexExecutable ?? "",
    wslCodexHome: source?.wslCodexHome ?? "",
    wslDefaultCwd: source?.wslDefaultCwd ?? "",
    ...normalizeWslNetworkSettings(source),
  };
}

function validateWslAccountProfile(profile, index) {
  const label = `WSL account profile ${index + 1}`;
  if (!isPlainObject(profile)) {
    throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `${label} must be an object.`);
  }
  const extra = Object.keys(profile).filter((key) => !PROFILE_FIELDS.includes(key));
  if (extra.length) {
    throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `${label} contains unsupported field ${JSON.stringify(extra[0])}.`);
  }
  for (const field of PROFILE_FIELDS) {
    if (!(field in profile) || typeof profile[field] !== "string") {
      throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `${label}.${field} must be a string.`);
    }
  }
  if (!PROFILE_ID.test(profile.id)) {
    throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `${label}.id must match ${PROFILE_ID}.`);
  }
  if (profile.name.length < 1 || profile.name.length > 64 || CONTROL_CHARACTER.test(profile.name) || !profile.name.trim()) {
    throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `${label}.name must be 1-64 non-control characters.`);
  }
  const distribution = profile.wslDistribution.trim();
  if (/[\/\\\0-\x1f\x7f]/.test(profile.wslDistribution) || (distribution && distribution.startsWith("-"))) {
    throw profileConfigurationError("WSL_ACCOUNT_PROFILE_INVALID", `${label}.wslDistribution must be a valid WSL distribution name.`);
  }
  validateLinuxPath(profile.wslCodexExecutable, `${label}.wslCodexExecutable`, false);
  validateLinuxPath(profile.wslCodexHome, `${label}.wslCodexHome`, true);
  validateLinuxPath(profile.wslDefaultCwd, `${label}.wslDefaultCwd`, false);
}

function validateLinuxPath(value, label, required) {
  const trimmed = value.trim();
  if (!trimmed && !required) return;
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//") || /[\\\0-\x1f\x7f]/.test(trimmed)) {
    throw profileConfigurationError(
      "WSL_ACCOUNT_PROFILE_INVALID",
      `${label} must${required ? " be an explicit nonblank" : " be empty or an"} absolute Linux path.`,
    );
  }
}

function normalizeLinuxPath(value) {
  return posixPath.normalize(value).replace(/\/+$/, "") || "/";
}

function casefold(value) {
  return value.toLocaleLowerCase("en-US");
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function profileConfigurationError(code, message) {
  const error = new Error(`WSL account profile configuration error: ${message}`);
  error.code = code;
  return error;
}

function nonBlank(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
