import { describe, expect, it, vi } from "vitest";
import { OpenAiCompatibleLlm } from "../src/llm/openaiCompatible.js";

const config = {
  baseUrl: "https://llm.example.com/v1/",
  apiKey: "chave-de-teste",
  model: "modelo-a",
};

describe("OpenAiCompatibleLlm", () => {
  it("posts to /chat/completions and returns the content", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: "olá" } }] }), {
          status: 200,
        }),
    );
    const llm = new OpenAiCompatibleLlm(config, fetchMock as unknown as typeof fetch);
    expect(await llm.complete([{ role: "user", content: "oi" }])).toBe("olá");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://llm.example.com/v1/chat/completions");
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "modelo-a", temperature: 0 });
  });

  it("throws on an error status", async () => {
    const fetchMock = vi.fn(async () => new Response("erro", { status: 500 }));
    const llm = new OpenAiCompatibleLlm(config, fetchMock as unknown as typeof fetch);
    await expect(llm.complete([])).rejects.toThrow("500");
  });

  it("never reaches the network in tests", () => {
    expect(() => fetch("https://example.com")).toThrow("blocked");
  });
});
