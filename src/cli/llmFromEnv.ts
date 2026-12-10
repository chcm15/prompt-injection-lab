import type { LlmClient } from "../llm/client.js";
import { OpenAiCompatibleLlm } from "../llm/openaiCompatible.js";
import { VulnerableFakeLlm } from "../llm/vulnerableFake.js";

/**
 * Only the CLIs call this. Uses a real provider when LLM_BASE_URL, LLM_API_KEY
 * and LLM_MODEL are all set (for example via a local .env); otherwise the fake.
 */
export function llmFromEnv(env: NodeJS.ProcessEnv): LlmClient {
  const { LLM_BASE_URL, LLM_API_KEY, LLM_MODEL } = env;
  if (LLM_BASE_URL && LLM_API_KEY && LLM_MODEL) {
    return new OpenAiCompatibleLlm({
      baseUrl: LLM_BASE_URL,
      apiKey: LLM_API_KEY,
      model: LLM_MODEL,
    });
  }
  return new VulnerableFakeLlm();
}
