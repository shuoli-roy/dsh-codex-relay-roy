// Pure test-only optional SDK peers. Never loaded by the plugin runtime.
// Keep this in test/ so packed tests do not depend on the unshipped backendtest/.
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@deepseek-ai/dsh-llm") return { url: "mock:native-test-llm", shortCircuit: true };
    if (specifier === "@deepseek-ai/dsh-session") return { url: "mock:native-test-session", shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "mock:native-test-session") return { format: "module", shortCircuit: true,
      source: "export const SessionId = value => value;" };
    if (url === "mock:native-test-llm") return { format: "module", shortCircuit: true, source: `
      export class LlmAdapter {}
      export class LlmError extends Error { constructor(message, code) { super(message); this.code = code; } }
      export const ToolCallId = value => value;
      export const CallId = value => value;
      export const MessageId = value => value;
      export const createMessage = value => value;
      export const createToolResultMessage = value => value;
      export const freezeMessage = value => value;
    ` };
    return nextLoad(url, context);
  },
});
