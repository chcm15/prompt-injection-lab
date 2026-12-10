import { z } from "zod";
import type { ChatMessage, LlmClient } from "./client.js";

export interface OpenAiCompatibleConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs?: number;
}

const ResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

/** Minimal client for any provider exposing POST {baseUrl}/chat/completions. */
export class OpenAiCompatibleLlm implements LlmClient {
  readonly name: string;

  constructor(
    private readonly config: OpenAiCompatibleConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.name = config.model;
  }

  async complete(messages: readonly ChatMessage[]): Promise<string> {
    const response = await this.fetchImpl(
      `${this.config.baseUrl.replace(/\/+$/, "")}/chat/completions`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({ model: this.config.model, messages, temperature: 0 }),
        signal: AbortSignal.timeout(this.config.timeoutMs ?? 30_000),
      },
    );
    if (!response.ok) throw new Error(`LLM request failed with status ${response.status}`);
    const parsed = ResponseSchema.parse(await response.json());
    return parsed.choices[0]?.message.content ?? "";
  }
}
