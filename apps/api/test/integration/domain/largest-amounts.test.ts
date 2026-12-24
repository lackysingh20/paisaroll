import {
  getInsightsSummary,
  getMonthlyRead,
  getReportCard,
  getTrackerSummary,
  listGoals,
  MAX_AMOUNT_PAISE,
} from '@paisaroll/contracts';
import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { closeCycles } from '../../../src/modules/cycle-close';
import { expectContract, useHarness } from '../../support/harness';
import { answers, ev, expense, newUser, push, setUpTracker } from './helpers';

/**
 * Every amount a member can send at its maximum in the contract (₹10 crore for an answer or a
 * deposit, ₹10,00,000 for an entry, ₹50,00,000 for a balance or a goal), through a cycle and its
 * close. Every route that shows money answers, with the exact paise.
 */
const h = useHarness();
const DEC = '2026-12-01';
const ENTRY = 100_000_000;
const BALANCE = 500_000_000;

/** Every number at a key ending in "Paise", anywhere in a body. */
function paiseIn(node: unknown, key = ''): number[] {
  if (typeof node === 'number') return key.endsWith('Paise') ? [node] : [];
  if (Array.isArray(node)) return node.flatMap((v) => paiseIn(v, key));
  if (node && typeof node === 'object')
    return Object.entries(node).flatMap(([k, v]) => paiseIn(v, k));
  return [];
}

it('the largest amounts stay exact on every route, before and after the close', async () => {
  const u = await newUser(h);
  const most = { status: 'known', value: MAX_AMOUNT_PAISE };
  const quiz = answers();
  const profile = await u.as('PUT', '/profile/financial', {
    source: 'quiz',
    baseVersion: null,
    answers: {
      ...quiz,
      salary: most,
      extraIncome: most,
      expenses: Object.fromEntries(Object.keys(quiz.expenses).map((k) => [k, most])),
      insurance: { ...quiz.insurance, premium: most },
      emergencyFund: most,
      monthlyInvestments: most,
    },
  });
  expect(profile.status).toBe(200);
  expect((await setUpTracker(u, { balancePaise: BALANCE })).status).toBe(200);

  const events = Array.from({ length: 40 }, () => ev.create(h, expense(h, ENTRY)));
  const pushed = await push(h, u, events);
  expect(pushed.body.results.map((r: { status: string }) => r.status)).toEqual(
    events.map(() => 'applied'),
  );

  // A goal takes no deposit once it is reached, so each gets one, of the most a deposit can be.
  const goalIds: string[] = [];
  for (const name of ['Goa trip', 'Ladakh trip', 'Kerala trip']) {
    const goal = await u.as('POST', '/goals', {
      kind: 'custom',
      tile: 'trip',
      name,
      targetPaise: BALANCE,
      targetDate: '2027-12-01',
    });
    expect(goal.status).toBe(201);
    goalIds.push(goal.body.id);
    const res = await u.as(
      'POST',
      `/goals/${goal.body.id}/deposits`,
      { direction: 'deposit', amountPaise: MAX_AMOUNT_PAISE, depositDate: '2026-12-06' },
      { 'idempotency-key': randomUUID() },
    );
    expect(res.status).toBe(201);
  }

  const SPENT = 40 * ENTRY;
  const SAVED = 3 * MAX_AMOUNT_PAISE;
  const routes = [
    '/profile/financial',
    '/tracker/summary',
    '/goals',
    `/goals/${goalIds[0]}/deposits`,
    '/bills',
    '/insights/today',
    '/insights/summary',
    '/insights/daymap',
    '/insights/report-card',
    '/insights/money-type',
    '/insights/year',
    '/insights/monthly-read',
    `/insights/monthly-read?cycle=${DEC}`,
    '/insights/monthly-reads',
    `/cycles/${DEC}/entries`,
  ];
  const readAll = async () => {
    const bodies: Record<string, unknown> = {};
    for (const path of routes) {
      const res = await u.as('GET', path);
      // `/insights/monthly-read?cycle=` has nothing to show until the cycle has closed.
      bodies[path] = res.status >= 500 ? res.status : res.body;
    }
    expect(Object.entries(bodies).filter(([, b]) => typeof b === 'number')).toEqual([]);
    expect(paiseIn(bodies).filter((n) => !Number.isSafeInteger(n))).toEqual([]);
  };
  const summary = async () => {
    const res = await u.as('GET', `/insights/summary?cycle=${DEC}`);
    expectContract(res, getInsightsSummary, 200);
    expect(res.body).toMatchObject({ spentPaise: SPENT, saved: { depositedPaise: SAVED } });
  };

  const goals = await u.as('GET', '/goals');
  expectContract(goals, listGoals, 200);
  const saved = new Map(
    goals.body.goals.map((g: { id: string; savedPaise: number }) => [g.id, g.savedPaise]),
  );
  expect(goalIds.map((id) => saved.get(id))).toEqual(goalIds.map(() => MAX_AMOUNT_PAISE));
  expectContract(await u.as('GET', '/tracker/summary'), getTrackerSummary, 200);
  await summary();
  await readAll();

  h.clock.set('2026-12-31T18:40:00.000Z');
  expect(await closeCycles(h.deps)).toMatchObject({ closed: 1 });
  h.clock.set('2027-01-01T04:30:00.000Z');
  await u.renew();

  const read = await u.as('GET', `/insights/monthly-read?cycle=${DEC}`);
  expectContract(read, getMonthlyRead, 200);
  expect(read.body.cards[0]).toMatchObject({ savedPaise: SAVED, goalName: 'Goa trip' });
  expect(read.body.cards[1]).toMatchObject({ spentPaise: SPENT });
  expectContract(await u.as('GET', `/insights/report-card?cycle=${DEC}`), getReportCard, 200);
  await summary();
  await readAll();
});
