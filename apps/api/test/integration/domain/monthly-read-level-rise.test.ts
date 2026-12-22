import { getMonthlyRead } from '@paisaroll/contracts';
import { schema } from '@paisaroll/db';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import { newUser, setUpTracker, takeQuiz, type User } from './helpers';

// `levelRiseAssessmentId` on GET /insights/monthly-read: the salary-day assessment whose rise the
// read reports. The tracker's salary day is the 1st.
const h = useHarness();
const { assessments, monthlySummaries } = schema;

async function at(iso: string, u?: User) {
  h.clock.set(iso);
  await u?.renew();
}

/** A user whose January 2027 cycle has closed. */
async function closedJanuary() {
  await at('2027-01-01T04:30:00.000Z');
  const u = await newUser(h);
  await takeQuiz(u);
  await setUpTracker(u);
  await at('2027-01-31T18:40:00.000Z', u); // 00:10 IST on 1 Feb
  await closeCycles(h.deps);
  const rows = await h.db.select().from(assessments).where(eq(assessments.userId, u.id));
  const closing = rows.find((r) => r.trigger === 'cycle_close')!;
  return { u, closing };
}

/** Makes the stored read one whose level rose to what its salary-day assessment says. */
const setBefore = (u: User, identityBefore: 'rookie' | null) =>
  h.db.update(monthlySummaries).set({ identityBefore }).where(eq(monthlySummaries.userId, u.id));

async function readOf(u: User, cycle?: string) {
  const res = await u.as('GET', `/insights/monthly-read${cycle ? `?cycle=${cycle}` : ''}`);
  expectContract(res, getMonthlyRead, 200);
  return res.body;
}

const levelChange = (read: { cards: { kind: string; levelChange?: unknown }[] }) =>
  read.cards.find((c) => c.kind === 'next_month')!.levelChange;

describe('levelRiseAssessmentId (GET /insights/monthly-read)', () => {
  it("is the salary-day assessment of the read's own cycle, whatever came after", async () => {
    const { u, closing } = await closedJanuary();
    expect(closing.identity).toBe('grinder');
    await setBefore(u, 'rookie');
    expect((await readOf(u, '2027-01-01')).levelRiseAssessmentId).toBe(closing.id);

    await at('2027-02-10T04:30:00.000Z', u);
    expect((await takeQuiz(u, { life: 6_000 }, 1)).status).toBe(200);
    await at('2027-02-28T18:40:00.000Z', u); // February closes too, with an assessment of its own
    await closeCycles(h.deps);
    const read = await readOf(u, '2027-01-01');
    expect(levelChange(read)).toEqual({ from: 'rookie', to: 'grinder' });
    expect(read.levelRiseAssessmentId).toBe(closing.id);
  });

  it("is absent when the level didn't rise, and for the month so far", async () => {
    const { u } = await closedJanuary();
    const same = await readOf(u, '2027-01-01');
    expect(levelChange(same)).toBeNull();
    expect(same).not.toHaveProperty('levelRiseAssessmentId');
    await setBefore(u, null);
    expect(await readOf(u, '2027-01-01')).not.toHaveProperty('levelRiseAssessmentId');
    await setBefore(u, 'rookie');
    expect(await readOf(u)).not.toHaveProperty('levelRiseAssessmentId');
  });
});
