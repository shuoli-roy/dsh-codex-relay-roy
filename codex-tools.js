import { createHash } from "node:crypto";
import { approvalPreview, askCodexQuestions, askMcpForm } from './turn-interactions.mjs';
import { codexRequestError } from './session-runtime.mjs';
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const CODEX_RESERVED_DYNAMIC_TOOL_PREFIX = "mcp__";
const DSH_MCP_TOOL_ALIAS_PREFIX = "relay_mcp__";

export const CODEX_APP_DYNAMIC_TOOLS = [
  {
    type: "namespace",
    name: "codex_app",
    description: "Tools provided by the Codex app.",
    tools: [
      {
        type: "function",
        name: "load_workspace_dependencies",
        description: "Locate the configured bundled workspace dependency runtime paths for this local desktop thread, including Node.js, Python, and useful libraries for working with spreadsheets, slide decks, Word documents, and PDFs. This is read-only and takes no arguments.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
      },
    ],
  },
];

export function codexDynamicTools(dshTools = [], builtins = CODEX_APP_DYNAMIC_TOOLS) {
  return codexDshToolSurface(dshTools, builtins).dynamicTools;
}

export function codexDshToolSurface(dshTools = [], builtins = CODEX_APP_DYNAMIC_TOOLS) {
  const bindings = codexDshToolBindings(dshTools);
  const tools = dshTools.map(tool => ({
    type: "function",
    name: bindings.originalToAlias.get(String(tool.name)),
    description: tool.description,
    inputSchema: structuredClone(tool.parameters),
  }));
  const dynamicTools = tools.length === 0
    ? structuredClone(builtins)
    : [...structuredClone(builtins), {
        type: "namespace",
        name: "dsh",
        description: "Tools contributed to this conversation through the DSH plugin runtime.",
        tools,
      }];
  return { dynamicTools, aliasToOriginal: bindings.aliasToOriginal };
}

export function codexDshToolBindings(dshTools = []) {
  const aliasToOriginal = new Map();
  const originalToAlias = new Map();
  const usedAliases = new Set();

  for (const tool of dshTools) {
    const original = String(tool.name);
    if (!original.startsWith(CODEX_RESERVED_DYNAMIC_TOOL_PREFIX)) {
      aliasToOriginal.set(original, original);
      originalToAlias.set(original, original);
      usedAliases.add(original);
    }
  }

  for (const tool of dshTools) {
    const original = String(tool.name);
    if (originalToAlias.has(original)) continue;
    const base = `${DSH_MCP_TOOL_ALIAS_PREFIX}${original.slice(CODEX_RESERVED_DYNAMIC_TOOL_PREFIX.length)}`;
    let alias = base;
    if (usedAliases.has(alias)) {
      const digest = createHash("sha256").update(original).digest("hex").slice(0, 10);
      alias = `${base}__${digest}`;
      let suffix = 2;
      while (usedAliases.has(alias)) alias = `${base}__${digest}_${suffix++}`;
    }
    aliasToOriginal.set(alias, original);
    originalToAlias.set(original, alias);
    usedAliases.add(alias);
  }
  return { aliasToOriginal, originalToAlias };
}

export async function handleCodexServerRequest(ctx, { adapter, runtime, request }) {
  const claim = runtime.claimRequest?.(request);
  if (runtime.claimRequest && !claim) return; // duplicate or already withdrawn
  const fence = claim?.signal;
  let signal;
  try {
    const threadId = request.params?.threadId ?? request.params?.conversationId;
    const sessionId = threadId ? adapter.dshSessionForInteractionThread(threadId) : null;
    const agent = sessionId ? ctx.agents.get(sessionId) : null;
    if (!agent) throw codexRequestError('NO_OWNER');
    const turnSignal = adapter.signalForInteractionThread?.(threadId);
    if (!turnSignal) throw codexRequestError('STALE');
    signal = AbortSignal.any([turnSignal, fence, claim?.sourceSignal ?? request.signal].filter(Boolean));
    let ownership;
    try { ownership = adapter.captureRequestOwnership(request); }
    catch { throw codexRequestError('STALE'); }
    const rootId = ownership.rootThreadId ?? threadId;
    const rootTurnId = adapter.mediaTurns?.get(rootId)?.context?.turnId;
    claim?.bindRoot(rootId, rootTurnId);
    // A native child uses its own turn id but the root's live DSH agent and
    // signal. Never compare the child's turn id with its parent's turn id.
    const check = () => {
      if (signal.aborted) throw codexRequestError('ASK_ABORTED');
      const current = adapter.mediaTurns?.get(threadId)?.context?.turnId;
      if (turnSignal !== adapter.signalForInteractionThread(threadId)
        || (ownership.sessionId && ownership.sessionId !== sessionId)
        || (ownership.threadId && ownership.threadId !== threadId)
        || (rootTurnId && rootTurnId !== adapter.mediaTurns?.get(rootId)?.context?.turnId)
        || agent !== ctx.agents.get(sessionId) || (adapter.agents && adapter.agents.get(sessionId) !== agent)
        || (current && request.params?.turnId && current !== request.params.turnId)) {
        throw codexRequestError('STALE');
      }
      try { adapter.assertRequestOwnership(ownership, request); }
      catch { throw codexRequestError('STALE'); }
    };
    check();
    if (request.method === "item/tool/call" || request.method === "item/dynamicTool/call") {
      await handleDynamicTool(runtime, request, adapter, agent, sessionId, { ownership, signal, fence, check });
      return;
    }
    if (isApproval(request.method)) {
      const offers=request.params?.availableDecisions;
      if (Array.isArray(offers) && !offers.includes('accept')) {
        await runtime.resolveRequest(request.id,{action:offers.includes('decline')?'decline':'cancel'}, fence);
        return;
      }
      const outcome = await waitForProvider(signal, () => ctx.approval.request({
        agent,
        toolName: approvalToolName(request),
        reason: approvalPreview(request,runtime),
        signal,
      }));
      check();
      await runtime.resolveRequest(request.id, {
        action: outcome === 'allowed-once' ? 'accept' : outcome==='cancelled' && (!offers || offers.includes?.('cancel')) ? 'cancel' : 'decline',
      }, fence);
      return;
    }
    if (request.method === 'item/tool/requestUserInput' || request.method==='mcpServer/elicitation/request') {
      const ask=async questions=>{
        check();
        const reply = await waitForProvider(signal, () => adapter.askRelayQuestions
          ? adapter.askRelayQuestions({agent,sessionId,threadId,request,questions,signal})
          : ctx.userQuestions.ask({agent,questions,signal}));
        check();return reply;
      };
      const response=request.method==='item/tool/requestUserInput'
        ? {answers:await askCodexQuestions(request.params?.questions,ask)} : await askMcpForm(request.params,ask);
      check();
      await runtime.resolveRequest(request.id,response,fence);
      return;
    }
    throw codexRequestError('UNSUPPORTED');
  } catch (error) {
    if (fence?.aborted) return; // withdrawn, disposed, or already answered
    const failure = codexRequestError(signal?.aborted ? 'ASK_ABORTED' : error?.code);
    runtime.rejectRequest(request.id, failure, fence);
  }
}

// Release the RPC even if a provider ignores cancellation or completes late.
// The signal never enters the serialized request or the public pending list.
async function waitForProvider(signal, start) {
  if (signal.aborted) throw codexRequestError('ASK_ABORTED');
  const abort = Promise.withResolvers();
  const cancel = () => abort.resolve();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const value = await Promise.race([start(), abort.promise]);
    if (signal.aborted) throw codexRequestError('ASK_ABORTED');
    return value;
  } catch (error) {
    if (signal.aborted || error?.code === 'ASK_ABORTED') throw codexRequestError('ASK_ABORTED');
    if (error?.code === 'ASK_CANCELLED') throw codexRequestError('ASK_CANCELLED');
    if (['CALLER_NOT_LIVE','DELEGATED_CALLER'].includes(error?.code)) throw codexRequestError('STALE');
    throw codexRequestError('PROVIDER_ERROR');
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

async function handleDynamicTool(runtime, request, adapter, agent, sessionId, { ownership, signal, fence, check }) {
  const respond = (success, text) => runtime.respondDynamicTool(request.id, success, text, fence);
  const { namespace, name: tool } = requestedTool(request.params);
  if ((namespace === "codex_app" || !namespace) && tool === "load_workspace_dependencies") {
    const result = workspaceDependenciesResult();
    respond(result.success, result.text);
    return;
  }
  if (namespace === "codex_app") {
    respond(false, `Unsupported Codex app tool ${tool}.`);
    return;
  }
  if (namespace === "dsh") {
    const originalTool = adapter.dshToolName(sessionId, tool);
    if (!originalTool) {
      respond(false, `DSH tool ${tool} is not available for this DSH turn.`);
      return;
    }
    // DSH 0.4 `ctx.tools.execute` runs a tool batch only; the removed
    // single-call form and `setExecutor` probe are gone. Never retry an
    // execution to detect an API version: the original call may have side effects.
    // No `log` is passed: Codex owns this turn's transcript, so a DSH
    // tool/call + tool/result pair must not be committed to the DSH log.
    const service = agent.ctx.tools;
    const callId = `codex:${request.id}`;
    const args = requestedArguments(request.params);
    const outcome = await waitForProvider(signal, () => service.execute({
      calls: [{ type:'tool-call', id:callId, name:originalTool, arguments:JSON.stringify(args) }], agent, signal,
    }));
    const result = outcome?.results?.find(item=>item.callId===callId)?.result;
    if (!result) throw Error('No matching tool result');
    check();
    adapter.captureToolImages?.(ownership.rootThreadId ?? request.params?.threadId,sessionId,result);
    respond(!result.isError, toolResultText(result));
    return;
  }
  respond(false, `Unknown Codex app tool ${tool}.`);
}

function requestedArguments(params = {}) {
  const raw = params.arguments ?? params.input ?? {};
  if (typeof raw !== "string") return raw;
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function toolResultText(result) {
  const text = (result.content ?? []).map((block) => {
    if (block?.type === "text") return block.text;
    if (block?.type === 'image') return '[Image attached to the DSH conversation]';
    try { return JSON.stringify(block); } catch { return String(block); }
  }).filter(Boolean).join("\n");
  if (text) return text;
  if (!result.isError && result.value !== undefined) {
    return typeof result.value === "string" ? result.value : JSON.stringify(result.value);
  }
  return result.isError ? (result.error?.message ?? "DSH tool failed") : "DSH tool completed.";
}

function requestedTool(params = {}) {
  const tool = params.tool;
  const namespace = typeof params.namespace === "string" ? params.namespace : null;
  if (typeof tool === "string") return splitToolName(namespace, tool);
  if (tool && typeof tool === "object") {
    return splitToolName(
      typeof tool.namespace === "string" ? tool.namespace : namespace,
      typeof tool.name === "string" ? tool.name : "",
    );
  }
  return splitToolName(namespace, typeof params.name === "string" ? params.name : "");
}

function splitToolName(namespace, name) {
  const match = /^([^.:]+)[.:](.+)$/.exec(name);
  if (match) return { namespace: namespace ?? match[1], name: match[2] };
  return { namespace, name };
}

function workspaceDependenciesResult() {
  const root = primaryRuntimeRoot();
  const dependencies = join(root, "dependencies");
  const version = runtimeVersion(root);
  const paths = [
    ["Git executable", "bin/fallback/git"],
    ["Node.js executable", "node/bin/node"],
    ["Node.js packages", "node/node_modules"],
    ["pnpm executable", "bin/fallback/pnpm"],
    ["Python executable", "python/bin/python3"],
    ["Python packages", "python"],
    ["Override binaries", "bin/override"],
    ["Fallback binaries", "bin/fallback"],
  ].map(([label, relative]) => [label, join(dependencies, relative)])
    .filter(([, path]) => existsSync(path));
  const available = paths.some(([label]) => label === "Node.js executable" || label === "Python executable");
  if (!available) return { success: false, text: "No bundled Node.js or Python runtime was found. Use available system tools or configure CODEX_PRIMARY_RUNTIME_ROOT; do not assume Desktop dependencies are installed." };
  return { success: true, text: [
    "These local runtime paths exist. Individual packages have not been exhaustively validated.",
    "",
    "### Workspace Dependencies",
    `- Bundle version: \`${version}\``,
    ...paths.map(([label, path]) => `- ${label}: \`${path}\``),
  ].join("\n") };
}

function primaryRuntimeRoot() {
  return process.env.CODEX_PRIMARY_RUNTIME_ROOT
    ?? join(homedir(), ".cache/codex-runtimes/codex-primary-runtime");
}

function runtimeVersion(root) {
  const manifest = join(root, "runtime.json");
  if (!existsSync(manifest)) return "unknown";
  try {
    const parsed = JSON.parse(readFileSync(manifest, "utf8"));
    return parsed.bundleVersion ?? "unknown";
  } catch {
    return "unknown";
  }
}

function isApproval(method) {
  return method === "item/commandExecution/requestApproval"
    || method === "item/fileChange/requestApproval"
    || method === "item/permissions/requestApproval"
    || method === "execCommandApproval"
    || method === "applyPatchApproval";
}

function approvalToolName(request) {
  if (request.method.includes("fileChange") || request.method === "applyPatchApproval") return "Codex file change";
  if (request.method.includes("permissions")) return "Codex permissions";
  return "Codex command";
}
