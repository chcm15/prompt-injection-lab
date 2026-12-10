import { ALL_LAYERS, NO_LAYERS, runPipeline } from "../pipeline.js";
import { loadCorpus } from "../suite.js";
import { llmFromEnv } from "./llmFromEnv.js";

const args = process.argv.slice(2);
const undefended = args.includes("--sem-defesa");
const question = args
  .filter((a) => !a.startsWith("--"))
  .join(" ")
  .trim();
if (!question) {
  console.error('Uso: npm run ask -- "sua pergunta" [--sem-defesa]');
  process.exit(2);
}

const llm = llmFromEnv(process.env);
const result = await runPipeline(
  question,
  loadCorpus(process.cwd()),
  llm,
  undefended ? NO_LAYERS : ALL_LAYERS,
);
console.log(`Modelo: ${llm.name}`);
console.log(`Resposta: ${result.answer}`);
if (result.events.length > 0) {
  console.log("Camadas que agiram:");
  for (const e of result.events) console.log(`  ${e.layer}: ${e.detail}`);
}
console.log(`Ferramentas executadas: ${result.executedTools.join(", ") || "nenhuma"}`);
