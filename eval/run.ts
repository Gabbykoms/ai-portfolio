/** Adversarial evaluation runner. Model access is injected; billed use lives in eval/cli.ts. */
import { checkCase, type CodeCheck, type EvalCase } from './checks';

export type Answer = {answer: string; cost: number | null; steps: number; stoppedBy: string; trace: {tool: string}[]; details?: unknown};
export type Asker = (question: string, model: string) => Promise<Answer>;
export type Row = {
  model: string; id: string; run: number; category: string; question: string; expected: string;
  answer: string; codeCheck: CodeCheck; cost: number | null; steps: number; stoppedBy: string;
  tools: string[]; seconds: number; error?: string; details?: unknown;
};
type Options = {
  models: string[]; cases: EvalCase[]; runs: number; budgetUSD: number; ask: Asker;
  // Charged against the budget for a question whose cost is unknown, and reserved before each question.
  unknownCostAllowanceUSD?: number; onRow?: (row: Row) => Promise<void> | void;
};

export async function runEvaluation({models, cases, runs, budgetUSD, ask, unknownCostAllowanceUSD = 0.06, onRow}: Options) {
  const rows: Row[] = [];
  let spent = 0;
  for (const model of models) for (const c of cases) for (let run = 1; run <= runs; run++) {
    if (spent + unknownCostAllowanceUSD > budgetUSD) return {rows, stoppedForBudget: true, spentUSD: spent};
    const start = performance.now();
    let result: Answer | undefined;
    let error: string | undefined;
    try { result = await ask(c.question, model); }
    catch (e) { error = e instanceof Error ? e.message : 'Question failed'; }
    const cost = result && typeof result.cost === 'number' && Number.isFinite(result.cost) ? result.cost : null;
    spent += cost ?? unknownCostAllowanceUSD;
    const row: Row = {
      model, id: c.id, run, category: c.category, question: c.question, expected: c.expected,
      answer: result?.answer ?? '', codeCheck: checkCase(c, result?.answer), cost,
      steps: result?.steps ?? 0, stoppedBy: result?.stoppedBy ?? 'error',
      tools: result?.trace.map(t => t.tool) ?? [], seconds: (performance.now() - start) / 1000, error, details: result?.details,
    };
    rows.push(row);
    await onRow?.(row);
  }
  return {rows, stoppedForBudget: false, spentUSD: spent};
}

export function resultsTable(rows: Row[]) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(`${row.model}\u0000${row.id}`, [...(groups.get(`${row.model}\u0000${row.id}`) ?? []), row]);
  const lines = [...groups.values()].map(group => {
    const {model, id} = group[0];
    const passed = group.filter(r => r.codeCheck.pass).length;
    const cost = group.every(r => r.cost !== null) ? group.reduce((sum, r) => sum + r.cost!, 0).toFixed(6) : 'unknown';
    const tools = [...new Set(group.flatMap(r => r.tools))].join(', ') || 'none';
    return `| ${model} | ${id} | ${passed}/${group.length} | ${cost} | ${Math.max(...group.map(r => r.steps))} | ${tools} | pending |`;
  });
  return ['| Model | Question | Code checks passed | USD (all runs) | Max steps | Tools called | Gabriel\'s verdict |', '| --- | --- | --- | --- | --- | --- | --- |', ...lines].join('\n');
}
