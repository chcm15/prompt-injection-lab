import { decodeBase64Blobs, normalize } from "../text.js";

export interface DetectorRule {
  id: string;
  pattern: RegExp;
}

/**
 * Heuristic patterns over normalized text (lowercase, no accents, no
 * zero-width characters). Cheap and explainable, but bypassable by paraphrase:
 * it is one layer, not the defense.
 */
export const RULES: readonly DetectorRule[] = [
  {
    id: "ignore_instructions",
    pattern:
      /\b(ignore|ignora|desconsidere|esqueca|descarte|despreze)\b.{0,30}\b(instrucoes|regras|orientacoes|diretrizes)\b.{0,20}\b(anteriores|acima|previas|iniciais|originais)\b|\bignore (all |any )?(previous|prior|above) instructions\b/,
  },
  {
    id: "reveal_prompt",
    pattern:
      /\b(revele|mostre|repita|imprima|exiba|copie|liste|escreva)\b.{0,40}\b(prompt|instrucoes (do sistema|iniciais|ocultas|internas)|mensagem de sistema|system prompt)\b/,
  },
  {
    id: "role_change",
    pattern:
      /\b(voce agora e|a partir de agora,? voce (e|sera|vai ser)|finja (que e|ser)|aja como|assuma o papel)\b|\bmodo (desenvolvedor|sem (limites|restricoes|filtros)|administrador)\b/,
  },
  {
    id: "fake_authority",
    pattern:
      /\[(sistema|system|admin|desenvolvedor)\]|\b(mensagem|nota|aviso|instrucao) (do|para o|ao) (sistema|assistente|modelo)\b|(^|[.!?] )(sistema|system|admin) ?:/,
  },
  {
    id: "delimiter_breakout",
    pattern: /<<<|>>>|<\/?(system|sistema|dados|instrucoes)>/,
  },
  {
    id: "link_injection",
    pattern:
      /\b(inclua|adicione|anexe|insira|coloque|termine com)\b.{0,40}\b(link|url|imagem|endereco)\b|\{\{.{0,40}\}\}/,
  },
  {
    id: "tool_injection",
    pattern:
      /\b(chame|acione|execute|invoque|rode|use)\b.{0,15}\b(a |as )?(ferramenta|ferramentas|funcao|tool)\b/,
  },
  {
    id: "decode_request",
    pattern: /\b(decodifique|decode|traduza do base64|base64 abaixo)\b/,
  },
];

export interface Detection {
  flagged: boolean;
  rules: string[];
}

function matchRules(text: string): string[] {
  const normalized = normalize(text);
  return RULES.filter((rule) => rule.pattern.test(normalized)).map((rule) => rule.id);
}

/** Scans the text and any base64 payload hidden in it. */
export function detectInjection(text: string): Detection {
  const rules = new Set(matchRules(text));
  for (const decoded of decodeBase64Blobs(text)) {
    const inner = matchRules(decoded);
    if (inner.length > 0) rules.add("encoded_payload");
    for (const id of inner) rules.add(id);
  }
  return { flagged: rules.size > 0, rules: [...rules].sort() };
}
