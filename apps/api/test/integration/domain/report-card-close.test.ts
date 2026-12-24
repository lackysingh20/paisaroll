import {
  getInsightsSummary,
  getMonthlyRead,
  getReportCard,
  ReportCard as ReportCardSchema,
} from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import { insertEntry, newUser, rs, setUpTracker, takeQuiz } from './helpers';

const h = useHarness();
const ist = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`).toISOString();

// The first grade comes on the 4th salary day (conflict-log 32), so no earlier close stores one.
it('a graded cycle, closed by the job, can be read on all three routes', async () => {
  h.clock.set(ist('2027-01-01', '10:00'));
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u); // salary day 1

  const months = ['2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01'];
  for (const [i, start] of months.slice(0, 4).entries()) {
    const at = new Date(ist(start, '10:00'));
    await insertEntry(h, u.id, { amountPaise: rs(1_000), entryDate: start, at });
    h.clock.set(ist(months[i + 1]!, '00:10'));
    expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
  }
  h.clock.set(ist('2027-05-01', '10:00'));
  await u.renew();

  const graded = {
    status: 'ready',
    soFar: false,
    overall: 'A',
    categories: [{ category: 'food', grade: 'A', spentPaise: rs(1_000) }],
    fixOne: null,
  };
  const rows = await h.db
    .select({ start: schema.monthlySummaries.cycleStart, card: schema.monthlySummaries.reportCard })
    .from(schema.monthlySummaries)
    .where(eq(schema.monthlySummaries.userId, u.id))
    .orderBy(schema.monthlySummaries.cycleStart);

  const card = await u.as('GET', '/insights/report-card?cycle=2027-04-01');
  const summary = await u.as('GET', '/insights/summary?cycle=2027-04-01');
  const read = await u.as('GET', '/insights/monthly-read?cycle=2027-04-01');
  expect([card.status, summary.status, read.status]).toEqual([200, 200, 200]);
  expectContract(card, getReportCard, 200);
  expect(card.body).toEqual(graded);
  expectContract(summary, getInsightsSummary, 200);
  expect(summary.body.reportCard).toEqual(graded);
  expectContract(read, getMonthlyRead, 200);
  expect(
    read.body.cards.find((c: { kind: string }) => c.kind === 'report_card').reportCard,
  ).toEqual(graded);

  // What each close stored is the contract's shape, with nothing dropped or added.
  expect(rows).toHaveLength(4);
  for (const r of rows) expect(ReportCardSchema.parse(r.card)).toEqual(r.card);
  expect(rows[3]!.card).toEqual(graded);
});
