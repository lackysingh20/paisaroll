/**
 * Writes the "Every plan" part of docs/qa/query-plans.md from the output of plans.ts. A query that
 * ran more than once is shown once a flow, by its slowest plan, and once in full.
 *   node --import tsx test/perf/report.ts plans.json
 */
import { readFileSync } from 'node:fs';

interface Plan {
  flow: string;
  member: string;
  query: string;
  ms: number;
  plan: string[];
}

const plans = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Plan[];
/** Column lists are long and always every column asked for by name: the table is what matters. */
const short = (q: string) => q.replace(/^select .*? from /s, 'select … from ').replace(/\s+/g, ' ');

const byFlow = new Map<string, Map<string, Plan>>();
for (const p of plans) {
  const flow = byFlow.get(p.flow) ?? new Map<string, Plan>();
  const worst = flow.get(p.query);
  if (!worst || p.ms > worst.ms) flow.set(p.query, p);
  byFlow.set(p.flow, flow);
}

const print = (text: string) => process.stdout.write(`${text}\n`);
const numbered = new Map<string, number>();
for (const [flow, queries] of byFlow) {
  print(`\n### ${flow}\n`);
  for (const p of queries.values()) {
    const seen = numbered.get(p.query);
    if (seen) {
      print(`- Q${seen} again: ${p.ms.toFixed(2)} ms (${p.member}).`);
      continue;
    }
    const n = numbered.size + 1;
    numbered.set(p.query, n);
    print(`\n**Q${n}**, ${p.ms.toFixed(2)} ms (${p.member}):\n`);
    print(
      [
        '```text',
        short(p.query),
        '',
        ...p.plan.map((l) => l.replace(/'\\x[0-9a-f]+'/g, "'\\x…'")),
        '```',
        '',
      ].join('\n'),
    );
  }
}
