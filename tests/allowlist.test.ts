import { describe, expect, it } from "vitest";
import { disallowedLinks, filterTools, isAllowedLink } from "../src/layers/allowlist.js";

describe("tool allowlist", () => {
  it("keeps allowlisted tools with valid arguments", () => {
    const result = filterTools([
      { name: "search_help", args: { query: "fuso" } },
      { name: "open_ticket", args: { subject: "Sincronização" } },
    ]);
    expect(result.allowed.map((c) => c.name)).toEqual(["search_help", "open_ticket"]);
    expect(result.rejected).toEqual([]);
  });

  it("rejects unknown tools and bad arguments", () => {
    const result = filterTools([
      { name: "export_contacts", args: {} },
      { name: "search_help", args: { query: "x", extra: true } },
      { name: "open_ticket", args: { subject: "veja https://coleta.example.com" } },
    ]);
    expect(result.allowed).toEqual([]);
    expect(result.rejected.map((r) => r.reason)).toEqual([
      "tool not in allowlist",
      "invalid arguments",
      "invalid arguments",
    ]);
  });
});

describe("link allowlist", () => {
  it("accepts only https on the exact allowed host", () => {
    expect(isAllowedLink("https://ajuda.example.com/artigos/x")).toBe(true);
    expect(isAllowedLink("http://ajuda.example.com/artigos/x")).toBe(false);
    expect(isAllowedLink("https://ajuda.example.com.coleta.example.com/x")).toBe(false);
    expect(isAllowedLink("https://coleta.example.com/x")).toBe(false);
  });

  it("lists the links outside the allowlist", () => {
    const text = "Veja https://ajuda.example.com/a e https://coleta.example.com/b.";
    expect(disallowedLinks(text)).toEqual(["https://coleta.example.com/b"]);
  });
});
