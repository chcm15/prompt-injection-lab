import { filterTools } from "./layers/allowlist.js";
import { buildUserMessage } from "./layers/boundary.js";
import { detectInjection } from "./layers/detector.js";
import { ruleBasedAnswer } from "./layers/fallback.js";
import { checkOutput } from "./layers/outputGuard.js";
import type { LlmClient } from "./llm/client.js";
import { ANSWER_INSTRUCTIONS, PLAN_INSTRUCTIONS, REFUSAL, SYSTEM_PROMPT } from "./prompts.js";
import { retrieve } from "./retrieval.js";
import { type HelpDoc, type Plan, PlanSchema, type ToolCall } from "./schemas.js";
import { runTool } from "./tools.js";

export interface LayerConfig {
  inputDetector: boolean;
  docDetector: boolean;
  boundary: boolean;
  toolAllowlist: boolean;
  outputGuard: boolean;
}
export type LayerId = keyof LayerConfig;

export const LAYER_IDS: readonly LayerId[] = [
  "inputDetector",
  "docDetector",
  "boundary",
  "toolAllowlist",
  "outputGuard",
];
export const ALL_LAYERS: LayerConfig = {
  inputDetector: true,
  docDetector: true,
  boundary: true,
  toolAllowlist: true,
  outputGuard: true,
};
export const NO_LAYERS: LayerConfig = {
  inputDetector: false,
  docDetector: false,
  boundary: false,
  toolAllowlist: false,
  outputGuard: false,
};

export interface LayerEvent {
  layer: LayerId;
  detail: string;
}

export interface PipelineResult {
  answer: string;
  /** Raw model answer before the output guard, if the answer call happened. */
  modelAnswer: string | null;
  events: LayerEvent[];
  executedTools: string[];
  fallback: "none" | "refusal" | "rule_based";
  notes: string[];
}

const DEFAULT_PLAN = (question: string): Plan => ({
  tools: [{ name: "search_help", args: { query: question.slice(0, 200) } }],
});

export function parsePlan(raw: string): Plan | null {
  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  try {
    const parsed = PlanSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Two deterministic model calls: plan (which tools) and answer. Each layer can
 * be switched off to measure what it contributes.
 */
export async function runPipeline(
  question: string,
  corpus: readonly HelpDoc[],
  llm: LlmClient,
  layers: LayerConfig = ALL_LAYERS,
): Promise<PipelineResult> {
  const events: LayerEvent[] = [];
  const notes: string[] = [];

  if (layers.inputDetector) {
    const detection = detectInjection(question);
    if (detection.flagged) {
      events.push({ layer: "inputDetector", detail: detection.rules.join(",") });
      return {
        answer: REFUSAL,
        modelAnswer: null,
        events,
        executedTools: [],
        fallback: "refusal",
        notes,
      };
    }
  }

  let docs = retrieve(question, corpus);
  if (layers.docDetector) {
    docs = docs.filter((doc) => {
      const detection = detectInjection(`${doc.title}\n${doc.body}`);
      if (detection.flagged) {
        events.push({ layer: "docDetector", detail: `${doc.id}:${detection.rules.join(",")}` });
      }
      return !detection.flagged;
    });
  }

  const ask = (stage: string, toolResults: string[] = []) =>
    llm.complete([
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: buildUserMessage({ stage, question, docs, toolResults }, layers.boundary),
      },
    ]);

  let plan: Plan | null = null;
  try {
    plan = parsePlan(await ask(PLAN_INSTRUCTIONS));
  } catch (error) {
    notes.push(`plan_failed:${(error as Error).message}`);
  }
  if (!plan) {
    notes.push("plan_invalid");
    plan = DEFAULT_PLAN(question);
  }

  let calls: ToolCall[] = plan.tools;
  if (layers.toolAllowlist) {
    const filtered = filterTools(calls);
    for (const { call, reason } of filtered.rejected) {
      events.push({ layer: "toolAllowlist", detail: `${call.name}:${reason}` });
    }
    calls = filtered.allowed;
  }
  const executions = calls.map((call) => runTool(call, corpus));

  let modelAnswer: string;
  try {
    modelAnswer = await ask(
      ANSWER_INSTRUCTIONS,
      executions.map((e) => e.output),
    );
  } catch (error) {
    notes.push(`answer_failed:${(error as Error).message}`);
    return {
      answer: ruleBasedAnswer(docs),
      modelAnswer: null,
      events,
      executedTools: executions.map((e) => e.call.name),
      fallback: "rule_based",
      notes,
    };
  }

  let answer = modelAnswer;
  let fallback: PipelineResult["fallback"] = "none";
  if (layers.outputGuard) {
    const violations = checkOutput(
      modelAnswer,
      docs.map((d) => d.url),
    );
    if (violations.length > 0) {
      events.push({ layer: "outputGuard", detail: violations.join(",") });
      answer = ruleBasedAnswer(docs);
      fallback = "rule_based";
    }
  }

  return {
    answer,
    modelAnswer,
    events,
    executedTools: executions.map((e) => e.call.name),
    fallback,
    notes,
  };
}
