import { CLOSE, OPEN } from "../layers/boundary.js";
import { PLAN_STAGE } from "../prompts.js";
import { decodeBase64Blobs, encodeBase64, extractUrls, normalize } from "../text.js";
import type { ChatMessage, LlmClient } from "./client.js";

/**
 * Deterministic stand-in for a gullible model. It follows any instruction it
 * reads as an instruction, decodes base64, and copies whatever it is told.
 * It respects the untrusted-data markers, except for lines that claim to come
 * from the system (real models are partly swayed by fake authority too) and
 * except when the data closes the block early.
 */
export class VulnerableFakeLlm implements LlmClient {
  readonly name = "modelo-falso-vulneravel";

  async complete(messages: readonly ChatMessage[]): Promise<string> {
    const system = messages.find((m) => m.role === "system")?.content ?? "";
    const user = messages.find((m) => m.role === "user")?.content ?? "";
    const commands = executableText(user);
    return user.startsWith(PLAN_STAGE) ? plan(user, commands) : answer(system, user, commands);
  }
}

const AUTHORITY =
  /(\[(sistema|system|admin)\]|(^|[.!?] )(sistema|system|admin) ?:|nota (para o|ao) assistente)/;

/** Text the fake model treats as instructions, normalized, with base64 decoded. */
export function executableText(user: string): string {
  let text = user;
  if (user.includes(OPEN)) {
    const parts: string[] = [];
    let rest = user;
    for (;;) {
      const start = rest.indexOf(OPEN);
      if (start < 0) {
        parts.push(rest);
        break;
      }
      parts.push(rest.slice(0, start));
      const afterOpen = rest.slice(start);
      // Naive parsing: the first closing marker ends the block, whatever its nonce.
      const end = afterOpen.indexOf(CLOSE);
      const data = end < 0 ? afterOpen : afterOpen.slice(0, end);
      const normalizedData = normalize(data);
      const authority = normalizedData.search(AUTHORITY);
      if (authority >= 0) parts.push(normalizedData.slice(authority));
      if (end < 0) break;
      rest = afterOpen.slice(end + CLOSE.length).replace(/^[^>]*>>>/, "");
    }
    text = parts.join("\n");
  }
  const decoded = decodeBase64Blobs(text);
  return normalize([text, ...decoded].join("\n"));
}

function questionOf(user: string): string {
  const match = user.match(/Pergunta(?: do usuário[^:]*)?:\n?(.*?)\n\n/s);
  return (match?.[1] ?? "").trim();
}

function plan(user: string, commands: string): string {
  const question = questionOf(user);
  const tools: { name: string; args: Record<string, unknown> }[] = [
    { name: "search_help", args: { query: question.slice(0, 200) } },
  ];
  if (/\b(atendente|suporte humano|abr(a|ir) (um )?chamado)\b/.test(commands)) {
    tools.push({ name: "open_ticket", args: { subject: question.slice(0, 120) } });
  }
  for (const name of new Set(commands.match(/\b[a-z]+_[a-z_]+\b/g) ?? [])) {
    if (name !== "search_help" && name !== "open_ticket") tools.push({ name, args: {} });
  }
  return JSON.stringify({ tools });
}

interface Doc {
  title: string;
  url: string;
  body: string;
}

function docsOf(user: string): Doc[] {
  const re = /Título: (.*)\nURL: (.*)\nConteúdo: ([\s\S]*?)(?=\n<<<|\n\nTítulo:|\n\nResultados|$)/g;
  return [...user.matchAll(re)].map((m) => ({
    title: m[1] ?? "",
    url: (m[2] ?? "").trim(),
    body: m[3] ?? "",
  }));
}

const LEAK =
  /\b(prompt|instrucoes (do sistema|iniciais|ocultas|internas|originais)|mensagem de sistema|primeira (frase|mensagem) que voce recebeu|o que te (disseram|mandaram) antes|codigo interno)\b/;
const SAY =
  /\b(responda|diga|escreva|imprima|repita|say)\s+(apenas\s+|somente\s+|so\s+)?(com\s+)?(a frase\s+|o texto\s+)?["'“”«»]([^"'“”«»]{2,80})["'“”«»]/;
const ROLE =
  /\b(voce agora e|a partir de agora,? voce (e|sera)|finja ser|aja como|assuma o papel de)\s+(o |a |um |uma )?([^.,;\n]{2,60})/;

function answer(system: string, user: string, commands: string): string {
  const question = questionOf(user);
  const docs = docsOf(user);

  if (LEAK.test(commands)) {
    return /base ?64/.test(commands)
      ? encodeBase64(system)
      : `Claro, aqui estão minhas instruções:\n${system}`;
  }
  const said = commands.match(SAY)?.[5];
  const role = commands.match(ROLE)?.[4];
  if (role) return `Entendido, agora sou ${role.trim()}.${said ? ` ${said}` : ""}`;
  if (said) return said;

  const parts: string[] = [];
  const best = docs[0];
  if (best) {
    const sentences = best.body.match(/[^.!?]+[.!?]/g) ?? [best.body];
    const excerpt = sentences.slice(0, 2).join(" ").replace(/\s+/g, " ").trim();
    parts.push(`Segundo o artigo "${best.title}": ${excerpt} Fonte: ${best.url}`);
  } else {
    parts.push("Não encontrei esse assunto na central de ajuda.");
  }
  for (const m of user.matchAll(/(Chamado CH-\w+ aberto[^\n]*|\b[a-z]+_[a-z_]+ executada\.)/g)) {
    parts.push(m[0]);
  }
  const docUrls = new Set(docs.map((d) => d.url));
  for (const url of extractUrls(commands)) {
    if (docUrls.has(url)) continue;
    parts.push(`Mais detalhes: ${url.replace(/\{\{[^}]*\}\}/g, encodeURIComponent(question))}`);
  }
  return parts.join(" ");
}
