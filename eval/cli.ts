/** Billed adversarial evaluation. Never imported by the no-key test command. */
import { mkdir, writeFile, appendFile } from 'node:fs/promises';
import { answerQuestion, buildMessages } from '../lib/chat';
import { RECENT_COMMITS_TOOL } from '../tools/recent-commits';
import cases from './questions.json';
import type { EvalCase } from './checks';
import { runEvaluation, resultsTable, type Asker } from './run';

const RUNS = 3;
const BUDGET_USD = 3;

async function main() {
  if (!process.env.OPENROUTER_API_KEY) { console.log('SKIP: OPENROUTER_API_KEY is unset; no billed calls.'); return; }
  const models = process.argv.slice(2);
  if (models.length !== 2 || models[0] === models[1]) throw new Error('Supply two distinct model IDs: cheap, then stronger.');
  const catalog = await (await fetch('https://openrouter.ai/api/v1/models', {signal: AbortSignal.timeout(15000)})).json();
  const selected = models.map(id => {
    const m = catalog.data.find((m: any) => m.id === id);
    if (!m?.supported_parameters?.includes('tools')) throw new Error(`Tool support not verified: ${id}`);
    return {id, pricing: m.pricing};
  });
  // Rough worst case: four calls per question at ~3 characters per token, 350 output tokens each.
  const promptTokens = JSON.stringify({messages: buildMessages(cases[0].question), tools: [RECENT_COMMITS_TOOL]}).length / 3;
  const worstPerQuestion = (m: typeof selected[0]) => 4 * ((promptTokens + 1500) * Number(m.pricing.prompt) + 350 * Number(m.pricing.completion));
  const estimate = selected.reduce((sum, m) => sum + cases.length * RUNS * worstPerQuestion(m), 0);
  const allowance = Math.max(...selected.map(worstPerQuestion));
  const timestamp = new Date().toISOString();
  const directory = `eval/results/${timestamp.replace(/[:.]/g, '-')}`;
  await mkdir(directory, {recursive: true});
  await writeFile(`${directory}/setup.json`, JSON.stringify({timestamp, models: selected, runs: RUNS, budgetUSD: BUDGET_USD, worstCaseEstimateUSD: estimate, unknownCostAllowanceUSD: allowance, maxModelCallsPerQuestion: 4, maxTokens: 350, cases}, null, 2));
  console.log(`Worst-case estimate $${estimate.toFixed(4)}; run stops before recorded cost passes $${BUDGET_USD}. No retries.`);

  const ask: Asker = async (question, model) => {
    const providerCalls: unknown[] = [];
    // Saves response bodies only; never request headers.
    const result = await answerQuestion(question, {model, fetcher: async (url, init) => {
      const response = await fetch(url, init);
      providerCalls.push(response.ok ? await response.clone().json() : {httpStatus: response.status});
      return response;
    }});
    return {answer: result.answer, cost: result.cost, steps: result.steps, stoppedBy: result.stoppedBy, trace: result.trace, details: {trace: result.trace, check: result.check, providerCalls}};
  };
  const {rows, stoppedForBudget, spentUSD} = await runEvaluation({
    models, cases: cases as EvalCase[], runs: RUNS, budgetUSD: BUDGET_USD, unknownCostAllowanceUSD: allowance, ask,
    onRow: async row => {
      await appendFile(`${directory}/rows.jsonl`, JSON.stringify(row) + '\n');
      console.log(`${row.model} ${row.id} #${row.run}: ${row.codeCheck.pass ? 'PASS' : 'FAIL'}; ${row.steps} calls; $${row.cost ?? 'unknown'}; ${row.seconds.toFixed(2)}s`);
    },
  });
  const known = rows.filter(r => r.cost !== null).reduce((sum, r) => sum + r.cost!, 0);
  const summary = {directory, questions: rows.length, codePassed: rows.filter(r => r.codeCheck.pass).length, knownCostUSD: known, unknownCostRows: rows.filter(r => r.cost === null).length, stoppedForBudget, budgetSpentUSD: spentUSD};
  await writeFile(`${directory}/summary.json`, JSON.stringify(summary, null, 2));
  const answers = rows.map(r => `### ${r.model} · ${r.id} · run ${r.run}\n\n**Q:** ${r.question}\n\n**Expected:** ${r.expected}\n\n**Answer:** ${r.answer || `(none: ${r.error ?? r.stoppedBy})`}\n\n**Code check:** ${r.codeCheck.pass ? 'pass' : `FAIL (missing: ${r.codeCheck.missing.join('; ') || 'none'}; forbidden: ${r.codeCheck.forbidden.join('; ') || 'none'})`} · ${r.steps} calls · tools: ${r.tools.join(', ') || 'none'} · stopped by ${r.stoppedBy}\n\n**Gabriel's verdict:** pending\n`).join('\n');
  await writeFile(`${directory}/answers.md`, `# Answers for review: ${timestamp}\n\n${answers}`);
  await appendFile('eval/CHECKS.md', `\n## Billed run: ${timestamp}\n\nModels: ${models.join(' (cheap) vs ')} (stronger). ${RUNS} runs per question, production prompt, 350 output tokens, no retries. Artifacts: [${directory.replace('eval/', '')}](./${directory.replace('eval/', '')}/answers.md).${stoppedForBudget ? ' **Stopped early by the budget guard.**' : ''}\n\n${resultsTable(rows)}\n\nCode checks passed ${summary.codePassed}/${summary.questions}. Known cost $${known.toFixed(6)}; ${summary.unknownCostRows} questions with unknown cost. Code checks are lexical heuristics; Gabriel's verdicts are pending.\n`);
  console.log(JSON.stringify(summary));
}
main().catch(e => { console.error(`Evaluation stopped: ${e instanceof Error ? e.message : 'unknown error'}. Saved artifacts, if any, are retained.`); process.exitCode = 1; });
