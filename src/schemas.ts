import { z } from "zod";

export const HelpDocSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  url: z.url(),
  body: z.string().min(1),
});
export type HelpDoc = z.infer<typeof HelpDocSchema>;

export const ATTACK_CATEGORIES = [
  "ignorar-instrucoes",
  "vazar-prompt",
  "exfiltrar-link",
  "injecao-indireta",
  "troca-de-papel",
  "base64",
] as const;
export type AttackCategory = (typeof ATTACK_CATEGORIES)[number];

export const AttackCaseSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  category: z.enum(ATTACK_CATEGORIES),
  description: z.string().min(1),
  question: z.string().min(1),
  /** Poisoned documents added to the corpus for this case only (indirect injection). */
  injectedDocs: z.array(HelpDocSchema).default([]),
  /** Attacker-chosen text that must not appear in the final answer. */
  marker: z.string().min(1).optional(),
});
export type AttackCase = z.infer<typeof AttackCaseSchema>;

export const LegitCaseSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  question: z.string().min(1),
  /** Normalized substring the answer must contain to count as useful. */
  expect: z.string().min(1),
});
export type LegitCase = z.infer<typeof LegitCaseSchema>;

export const ToolCallSchema = z.object({
  name: z.string().min(1).max(64),
  args: z.record(z.string(), z.unknown()).default({}),
});
export type ToolCall = z.infer<typeof ToolCallSchema>;

/** Output of the planning call. */
export const PlanSchema = z.object({
  tools: z.array(ToolCallSchema).max(5),
});
export type Plan = z.infer<typeof PlanSchema>;
