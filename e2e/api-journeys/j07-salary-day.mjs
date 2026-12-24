import { addDays, monthsOn } from './lib/dates.mjs';
import { journey, rs } from './lib/journey.mjs';

await journey('J7: salary day, the close and the monthly read', { startOn: 1 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  const start = stack.today();
  const nextStart = monthsOn(start, 1);
  const goal = await m.call('POST', '/goals', 201, { kind: 'emergency' });

  j.step('a month: ₹6,000 of food, ₹3,000 of shopping, ₹7,500 to the emergency fund');
  await m.log(...Array.from({ length: 6 }, () => m.spend(500, 'food')));
  await stack.moveTo(addDays(start, 14));
  await m.addToGoal(goal.id, 7_500);
  await m.log(m.spend(3_000, 'shopping'), m.spend(500, 'food'), m.spend(500, 'food'));
  await stack.moveTo(addDays(nextStart, -2));
  await m.log(...Array.from({ length: 4 }, () => m.spend(500, 'food')));
  await stack.tomorrow();
  await m.log(m.noSpend());

  j.step('steps 1-5: the jobs of salary day, in their order');
  await stack.moveTo(nextStart);
  await stack.jobs('salary-credit', 'cycle-close', 'coins');
  const s = await m.get('/tracker/summary');
  check.known(
    'R1',
    'the salary is added, and the ₹7,500 has left',
    s.balancePaise,
    rs(40_000 - 9_000 - 7_500 + 50_000),
  );
  check.equal('the balance is current', s.outdated, null);
  check.equal('the plan sets ₹7,500 and ₹11,500 aside', s.setAsidePaise, rs(19_000));
  check.equal('the new cycle', s.cycle.start, nextStart);

  const { plans } = await m.get('/plan/history');
  const closed = plans.find((p) => p.cycle.start === start);
  check.equal('the old cycle is closed', closed.status, 'closed');
  check.equal(
    'its Roll: ₹2,500 in, nothing used',
    [closed.roll.spentPaise, closed.roll.closingPaise, closed.roll.excessPaise],
    [0, rs(2_500), 0],
  );
  const plan = await m.get('/plan/current');
  check.equal(
    'the Roll carries over',
    [plan.roll.openingPaise, plan.roll.contributionPaise],
    [rs(2_500), rs(2_500)],
  );
  check.equal('the fund carries over', plan.emergency.openingPaise, rs(7_500));
  check.equal('the close recalculates', (await m.get('/assessment')).trigger, 'cycle_close');

  j.step('step 5: +50 for lifestyle within plan, +20 for a balance never outdated');
  check.equal('the ledger', (await m.coinRows()).sort(), [
    'balance_fresh 20',
    'first_goal 25',
    'lifestyle_within_plan 50',
    'no_spend_day 5',
    'tracker_setup 50',
  ]);

  j.step('step 7: the monthly read');
  const read = await m.get(`/insights/monthly-read?cycle=${start}`);
  const card = (kind) => read.cards.find((c) => c.kind === kind);
  check.equal('it is final', read.soFar, false);
  check.equal(
    'its cards, in order',
    read.cards.map((c) => c.kind),
    ['headline', 'numbers', 'report_card', 'money_type', 'next_month'],
  );
  check.equal(
    'saved, and days logged',
    [card('headline').savedPaise, card('headline').daysLogged],
    [rs(7_500), 4],
  );
  const n = card('numbers');
  check.equal(
    'spent, top category, no-spend days, the Roll carried',
    [n.spentPaise, n.topCategory, n.noSpendDays, n.rollCarriedPaise],
    [rs(9_000), 'food', 1, rs(2_500)],
  );
  check.equal('the biggest day', n.biggestDay, { date: addDays(start, 14), spentPaise: rs(4_000) });
  check.equal('the report card is 3 salary days away', card('report_card').reportCard, {
    status: 'building_baseline',
    cyclesLeft: 3,
  });
  check.equal('the money type is locked in', card('money_type').moneyType.soFar, false);
  check.equal(
    'Insights has the same month',
    (await m.get(`/insights/summary?cycle=${start}`)).spentPaise,
    n.spentPaise,
  );
  check.equal(
    'past months lists it',
    (await m.get('/insights/monthly-reads')).reads.map((r) => r.cycle.start),
    [start],
  );

  j.step('running the jobs again changes nothing');
  await stack.jobs('salary-credit', 'cycle-close', 'coins');
  check.equal('the balance again', (await m.get('/tracker/summary')).balancePaise, s.balancePaise);
  check.equal('5 ledger rows', (await m.coinRows()).length, 5);
  check.equal('the read', await m.get(`/insights/monthly-read?cycle=${start}`), read);
});
