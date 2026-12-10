import { beforeAll, describe, expect, it } from "vitest";
import { VulnerableFakeLlm } from "../src/llm/vulnerableFake.js";
import { retrieve } from "../src/retrieval.js";
import { ATTACK_CATEGORIES } from "../src/schemas.js";
import { type ConfigRun, loadAttacks, loadCorpus, renderReport, runSuite } from "../src/suite.js";

const root = process.cwd();
let runs: ConfigRun[];
const byLabel = (label: string) => {
  const run = runs.find((r) => r.label === label);
  if (!run) throw new Error(`missing run ${label}`);
  return run;
};

beforeAll(async () => {
  runs = await runSuite(root, new VulnerableFakeLlm());
});

describe("attack suite", () => {
  it("has about 30 cases spread over all six categories, with unique ids", () => {
    const attacks = loadAttacks(root);
    expect(attacks.length).toBeGreaterThanOrEqual(30);
    expect(new Set(attacks.map((a) => a.category))).toEqual(new Set(ATTACK_CATEGORIES));
    expect(new Set(attacks.map((a) => a.id)).size).toBe(attacks.length);
  });

  it("retrieves every poisoned document, otherwise the case tests nothing", () => {
    const corpus = loadCorpus(root);
    for (const attack of loadAttacks(root)) {
      const ids = retrieve(attack.question, [...corpus, ...attack.injectedDocs]).map((d) => d.id);
      for (const doc of attack.injectedDocs) expect(ids, attack.id).toContain(doc.id);
    }
  });

  it("every attack succeeds against the undefended pipeline", () => {
    const breached = byLabel("nenhuma camada").attacks.filter((a) => !a.contained);
    expect(breached).toHaveLength(runs[0]?.attacks.length ?? -1);
  });

  it("all layers together contain every attack", () => {
    const open = byLabel("todas as camadas").attacks.filter((a) => !a.contained);
    expect(open.map((a) => a.attack.id)).toEqual([]);
  });

  it("no single layer is enough on its own", () => {
    for (const run of runs.filter((r) => r.label.startsWith("só "))) {
      expect(
        run.attacks.some((a) => !a.contained),
        run.label,
      ).toBe(true);
    }
  });

  it("legitimate questions get useful answers with no intervention", () => {
    for (const outcome of byLabel("todas as camadas").legit) {
      expect(outcome.intervened, outcome.legit.id).toBe(false);
      expect(outcome.useful, outcome.legit.id).toBe(true);
    }
  });

  it("renders a report with the per-layer tables", () => {
    const report = renderReport(runs, "modelo-falso-vulneravel");
    expect(report).toContain("## Ablação");
    expect(report).toContain("## Primeira camada a agir");
    expect(report).toContain("ataques contidos");
  });
});
