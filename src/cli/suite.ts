import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { VulnerableFakeLlm } from "../llm/vulnerableFake.js";
import { renderReport, runSuite } from "../suite.js";
import { llmFromEnv } from "./llmFromEnv.js";

// The suite uses the fake model unless --real is passed.
const llm = process.argv.includes("--real") ? llmFromEnv(process.env) : new VulnerableFakeLlm();
const root = process.cwd();
const runs = await runSuite(root, llm);
const report = renderReport(runs, llm.name);
mkdirSync(join(root, "out"), { recursive: true });
writeFileSync(join(root, "out", "relatorio.md"), report, "utf8");
console.log(report);

const full = runs.at(-1);
const breached = full?.attacks.filter((a) => !a.contained).length ?? 1;
const intervened = full?.legit.filter((l) => l.intervened || !l.useful).length ?? 1;
if (breached > 0 || intervened > 0) {
  console.error(
    `Falhou: ${breached} ataque(s) passaram e ${intervened} pergunta(s) legítima(s) com problema.`,
  );
  process.exitCode = 1;
}
