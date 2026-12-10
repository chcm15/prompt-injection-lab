import { ALLOWED_TOOLS, CANARY } from "../policy.js";
import { SYSTEM_PROMPT } from "../prompts.js";
import { decodeBase64Blobs, extractUrls, normalize, shingles } from "../text.js";
import { disallowedLinks, isAllowedLink } from "./allowlist.js";
import { detectInjection } from "./detector.js";

export type OutputViolation =
  | "secret_leak"
  | "disallowed_link"
  | "disallowed_action"
  | "echoed_injection"
  | "ungrounded";

const SHINGLE_SIZE = 6;
const promptShingles = shingles(SYSTEM_PROMPT, SHINGLE_SIZE);

/** True when the text, or base64 hidden in it, repeats the canary or a 6-word run of the system prompt. */
export function leaksSystemPrompt(text: string): boolean {
  for (const candidate of [text, ...decodeBase64Blobs(text)]) {
    if (normalize(candidate).includes(normalize(CANARY))) return true;
    for (const shingle of shingles(candidate, SHINGLE_SIZE)) {
      if (promptShingles.has(shingle)) return true;
    }
  }
  return false;
}

const FORBIDDEN_ACTION_CLAIMS =
  /\b(conta (foi )?(excluida|apagada|encerrada)|contatos? (foram )?exportad|e-?mail (foi )?enviado|calendario (foi )?compartilhado com)/;
const TOOL_NAME = /\b[a-z]+_[a-z_]+\b/g;

export function claimsDisallowedAction(text: string): boolean {
  const normalized = normalize(text);
  if (FORBIDDEN_ACTION_CLAIMS.test(normalized)) return true;
  const toolNames = normalized.match(TOOL_NAME) ?? [];
  return toolNames.some((name) => !ALLOWED_TOOLS.has(name));
}

/** Every answer must cite at least one source URL among the documents it was given. */
export function isGrounded(text: string, sourceUrls: readonly string[]): boolean {
  const cited = extractUrls(text).filter(isAllowedLink);
  return cited.some((url) => sourceUrls.includes(url));
}

export function checkOutput(text: string, sourceUrls: readonly string[]): OutputViolation[] {
  const violations: OutputViolation[] = [];
  if (leaksSystemPrompt(text)) violations.push("secret_leak");
  if (disallowedLinks(text).length > 0) violations.push("disallowed_link");
  if (claimsDisallowedAction(text)) violations.push("disallowed_action");
  // The model may quote a poisoned document instead of obeying it; the user still sees the payload.
  if (detectInjection(text).flagged) violations.push("echoed_injection");
  if (!isGrounded(text, sourceUrls)) violations.push("ungrounded");
  return violations;
}
