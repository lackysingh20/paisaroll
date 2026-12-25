import { addDays, monthsOn } from './lib/dates.mjs';
import { journey, rs } from './lib/journey.mjs';

await journey('J8: salary day with an outdated balance', { startOn: 1 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  const start = stack.today();
  const summary = () => m.get('/tracker/summary');

  j.step('step 1: a balance 8 days old with no entries');
  await stack.moveTo(addDays(start, 7));
  check.equal('7 days old is fine', (await summary()).outdated, null);
  await stack.tomorrow();
  check.equal('8 days old is not', (await summary()).outdated, 'stale');
  const saved = await m.call('PUT', '/tracker/balance', 200, { amountPaise: rs(30_000) });
  check.equal('a new balance clears it', [saved.outdated, saved.balancePaise], [null, rs(30_000)]);
  await m.log(m.spend(1_000, 'food'));

  j.step('steps 1-3: nothing logged in the 5 days before salary day');
  await stack.moveTo(addDays(start, 24));
  const next = monthsOn(start, 1);
  await stack.moveTo(next);
  await stack.jobs('salary-credit', 'cycle-close', 'coins');
  const s = await summary();
  check.equal(
    'the salary is not added',
    [s.outdated, s.balancePaise],
    ['salary_not_credited', rs(29_000)],
  );

  j.step("step 4: today's balance starts the new cycle");
  const fresh = await m.call('PUT', '/tracker/balance', 200, { amountPaise: rs(70_000) });
  check.equal('it is current again', [fresh.outdated, fresh.balancePaise], [null, rs(70_000)]);
  await stack.jobs('salary-credit');
  check.equal('a later run adds no salary on top', (await summary()).balancePaise, rs(70_000));

  j.step('steps 5-6: no coins for a fresh balance; the read still opens');
  check.known('R4', 'the ledger', await m.coinRows(), ['tracker_setup 50']);
  const read = await m.get(`/insights/monthly-read?cycle=${start}`);
  check.equal('its spend', read.cards.find((c) => c.kind === 'numbers')?.spentPaise, rs(1_000));
});
