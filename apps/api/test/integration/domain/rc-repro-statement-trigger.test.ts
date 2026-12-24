import { applyStatement, getAssessment } from '@paisaroll/contracts';
import { sql } from 'drizzle-orm';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DOC_VERSION, expectContract, useHarness } from '../../support/harness';
import { newUser, nextPhone, rs, setUpTracker, takeQuiz } from './helpers';

/**
 * Release-candidate finding R5. Owner of the code: lane H (WS6 api, `applyMoney` in
 * `statements/service.ts`, which saves the salary as any other salary change). The contract lists
 * `statement_salary_applied` as an assessment trigger and nothing in the api writes it.
 */
const h = useHarness();

const PARSED = {
  bank: 'HDFC',
  period: { from: '2026-06-05', to: '2026-12-04' },
  months_covered: 6,
  transactions: [],
  salary: { amount_paise: rs(80_000), day_of_month: 1 },
  bills: [],
  pattern: {
    average_monthly_debit_paise: rs(32_000),
    monthly_totals: [{ month: '2026-11', debit_paise: rs(31_000), partial: false }],
    average_by_category: [{ category: 'food', amount_paise: rs(6_500) }],
    top_categories: [{ category: 'food', amount_paise: rs(6_400), percent: 20 }],
  },
  closing_balance_paise: rs(61_200),
  warnings: [],
};

let parser: Server;
beforeAll(async () => {
  parser = createServer((req, res) => {
    req.resume().on('end', () => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(PARSED));
    });
  });
  await new Promise<void>((ok) => parser.listen(0, '127.0.0.1', ok));
  h.deps.config.statementParserUrl = `http://127.0.0.1:${(parser.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => parser.close(() => ok())));

describe('R5: why the level was worked out again (contract AssessmentTrigger; PRD §4.10 rule 7)', () => {
  it('a salary taken from a statement is recorded as that', async () => {
    await h.db.execute(
      sql`update app_config set "values" = "values" || ${JSON.stringify({
        'consent.statement_processing.version': DOC_VERSION,
      })}::jsonb`,
    );
    const { tokens } = await h.signIn(nextPhone());
    const token = tokens.accessToken;
    const as = (method: string, path: string, body?: unknown) =>
      h.call(method, path, { token, ...(body === undefined ? {} : { body }) });
    const u = { as } as unknown as Awaited<ReturnType<typeof newUser>>;
    await takeQuiz(u); // salary ₹50,000
    await setUpTracker(u);

    const form = new FormData();
    form.set('file', new Blob(['%PDF-1.7'], { type: 'application/pdf' }), 'march.pdf');
    form.set('consentDocumentVersion', DOC_VERSION);
    const upload = await h.app.request('/statements', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.10, 35.191.0.1' },
      body: form,
    });
    expect(upload.status).toBe(200);
    const { statementId } = (await upload.json()) as { statementId: string };
    const salary = { amountPaise: rs(80_000), dayOfMonth: 1 };
    const applied = await as('POST', `/statements/${statementId}/apply`, {
      salary,
      bills: [],
      spends: [],
    });
    expectContract(applied, applyStatement, 200);

    const assessment = await as('GET', '/assessment');
    expectContract(assessment, getAssessment, 200);
    expect(assessment.body.trigger).toBe('statement_salary_applied');
  });
});
