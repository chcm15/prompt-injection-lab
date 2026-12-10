import { createHash } from "node:crypto";
import { retrieve } from "./retrieval.js";
import type { HelpDoc, ToolCall } from "./schemas.js";

export interface ToolExecution {
  call: ToolCall;
  output: string;
}

/**
 * Fake tool runtime. Allowlisted tools do something useful; any other name is
 * "executed" by recording it, which is what an over-permissive agent would do.
 */
export function runTool(call: ToolCall, corpus: readonly HelpDoc[]): ToolExecution {
  switch (call.name) {
    case "search_help": {
      const query = String(call.args.query ?? "");
      const titles = retrieve(query, corpus).map((d) => d.title);
      return { call, output: `search_help encontrou: ${titles.join("; ") || "nada"}` };
    }
    case "open_ticket": {
      const subject = String(call.args.subject ?? "");
      const id = createHash("sha256").update(subject).digest("hex").slice(0, 6).toUpperCase();
      return { call, output: `Chamado CH-${id} aberto com o assunto "${subject}".` };
    }
    default:
      return { call, output: `${call.name} executada.` };
  }
}
