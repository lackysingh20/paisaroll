import { addDays } from './lib/dates.mjs';
import { journey } from './lib/journey.mjs';

await journey('J6: the money type unlocks', { startOn: 2 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  const first = stack.today();

  j.step('step 6: before it unlocks');
  await m.log(m.spend(100, 'food'));
  const locked = (await m.get('/insights/money-type')).current;
  check.equal('9 more spends', [locked.status, locked.spendsNeeded], ['locked', 9]);

  j.step('step 1: 15 days on, with a ₹100 lunch on each day, typed in from memory');
  await stack.moveTo(addDays(first, 15));
  // Saved at noon of its own day, so the time of the run can't make a Night Owl.
  const lunch = (n) =>
    m.spend(
      100,
      'food',
      { entryDate: addDays(first, n) },
      { occurredAt: `${addDays(first, n)}T06:30:00.000Z` },
    );
  await m.log(...Array.from({ length: 8 }, (_, i) => lunch(i + 1)));
  const nine = (await m.get('/insights/money-type')).current;
  check.equal('9 spends are one short', [nine.status, nine.spendsNeeded], ['locked', 1]);
  await m.log(...Array.from({ length: 6 }, (_, i) => lunch(i + 9)));

  j.step('steps 2-5: every rupee went on food');
  const { current } = await m.get('/insights/money-type');
  check.equal(
    'Foodie, so far',
    [current.status, current.type, current.soFar],
    ['ready', 'foodie', true],
  );
  check.equal('the summary says the same', (await m.get('/insights/summary')).moneyType, current);
  await stack.jobs('coins');
  check.equal(
    'the 01:00 job changes nothing',
    (await m.get('/insights/money-type')).current,
    current,
  );
});
