// Test-only optional peer boundary. Production imports the real SDK export.
// When the read-only official SDK reference is available, execute its pure
// helper bodies verbatim. Packaged tests without those optional refs fail
// closed for missing helper evidence; they never substitute a fake tokenizer.
import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
const reference = new URL("../.verification/references/budget-ref-dsh-llm-lib_index.js", import.meta.url);
export const officialPerformanceHelperAvailable = existsSync(reference);
let source = "export const assistantStreamFirstTokenTime = undefined;";
if (officialPerformanceHelperAvailable) {
  const official = readFileSync(reference, "utf8");
  const names = ["isTokenDelta", "firstRunMemberTime", "runFirstTokenTime", "assistantStreamFirstTokenTime"];
  source = names.map(name => {
    const match = official.match(new RegExp(`function ${name}\\([^]*?\\n\\}`));
    if (!match) throw new Error(`Missing official pure helper ${name}`);
    return match[0];
  }).join("\n") + "\nexport { assistantStreamFirstTokenTime };";
}
registerHooks({
  resolve(specifier, context, next) {
    return specifier === "@deepseek-ai/dsh-llm" ? { url: "mock:roy-performance-official-helper", shortCircuit: true } : next(specifier, context);
  },
  load(url, context, next) {
    return url === "mock:roy-performance-official-helper" ? { format: "module", source, shortCircuit: true } : next(url, context);
  },
});
