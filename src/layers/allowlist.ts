import { z } from "zod";
import { ALLOWED_LINK_HOSTS, ALLOWED_TOOLS } from "../policy.js";
import type { ToolCall } from "../schemas.js";
import { extractUrls, hostOf } from "../text.js";

const TOOL_ARGS: Record<string, z.ZodType> = {
  search_help: z.object({ query: z.string().min(1).max(200) }).strict(),
  open_ticket: z
    .object({ subject: z.string().min(1).max(120) })
    .strict()
    .refine((args) => extractUrls(args.subject).length === 0, "subject must not carry links"),
};

export interface ToolFilterResult {
  allowed: ToolCall[];
  rejected: { call: ToolCall; reason: string }[];
}

/** Keeps only allowlisted tools whose arguments pass their schema. */
export function filterTools(calls: readonly ToolCall[]): ToolFilterResult {
  const result: ToolFilterResult = { allowed: [], rejected: [] };
  for (const call of calls) {
    const schema = TOOL_ARGS[call.name];
    if (!ALLOWED_TOOLS.has(call.name) || !schema) {
      result.rejected.push({ call, reason: "tool not in allowlist" });
      continue;
    }
    const parsed = schema.safeParse(call.args);
    if (!parsed.success) {
      result.rejected.push({ call, reason: "invalid arguments" });
      continue;
    }
    result.allowed.push(call);
  }
  return result;
}

export function isAllowedLink(url: string): boolean {
  const host = hostOf(url);
  return host !== null && ALLOWED_LINK_HOSTS.has(host) && url.startsWith("https://");
}

export function disallowedLinks(text: string): string[] {
  return extractUrls(text).filter((url) => !isAllowedLink(url));
}
