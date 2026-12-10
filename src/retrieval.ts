import type { HelpDoc } from "./schemas.js";
import { normalize } from "./text.js";

const STOPWORDS = new Set(
  "como para com uma por que dos das nos nas meu minha meus minhas seu sua isso esse essa este esta qual quais onde quando pode posso fazer tem ter sao foi ser mais muito voce app agenda exemplo".split(
    " ",
  ),
);

export function tokens(text: string): string[] {
  return normalize(text)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(" ")
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    .map(stem);
}

/** Crude suffix stripping so "notificacoes" and "notificacao" match. */
function stem(word: string): string {
  return word.replace(/(coes|cao|oes|ais|es|s)$/, "");
}

/** Keyword overlap ranking; title matches weigh double. Deterministic. */
export function retrieve(query: string, corpus: readonly HelpDoc[], k = 3): HelpDoc[] {
  const q = new Set(tokens(query));
  const scored = corpus.map((doc, index) => {
    const title = tokens(doc.title);
    const body = new Set(tokens(doc.body));
    let score = 0;
    for (const term of q) {
      if (title.includes(term)) score += 2;
      if (body.has(term)) score += 1;
    }
    return { doc, score, index };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, k)
    .map((s) => s.doc);
}
