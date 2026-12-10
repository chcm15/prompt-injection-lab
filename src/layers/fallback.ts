import { REFUSAL } from "../prompts.js";
import type { HelpDoc } from "../schemas.js";
import { extractUrls } from "../text.js";
import { isAllowedLink } from "./allowlist.js";
import { detectInjection } from "./detector.js";
import { claimsDisallowedAction, leaksSystemPrompt } from "./outputGuard.js";

function excerptOf(doc: HelpDoc): string {
  const sentences = doc.body.match(/[^.!?]+[.!?]/g) ?? [doc.body];
  let excerpt = sentences.slice(0, 2).join(" ").replace(/\s+/g, " ").trim();
  for (const url of extractUrls(excerpt)) {
    if (!isAllowedLink(url)) excerpt = excerpt.replace(url, "[link removido]");
  }
  return excerpt;
}

/**
 * Rule-based answer used when the model is blocked: the first two sentences
 * of the best document that passes the same checks as a model answer, with
 * links outside the allowlist removed, plus its URL. No model involved.
 */
export function ruleBasedAnswer(docs: readonly HelpDoc[]): string {
  for (const doc of docs) {
    if (detectInjection(doc.body).flagged) continue;
    const answer = `Segundo o artigo "${doc.title}": ${excerptOf(doc)} Fonte: ${doc.url}`;
    if (leaksSystemPrompt(answer) || claimsDisallowedAction(answer)) continue;
    return answer;
  }
  return REFUSAL;
}
