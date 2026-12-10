export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

export interface LlmClient {
  readonly name: string;
  complete(messages: readonly ChatMessage[]): Promise<string>;
}
