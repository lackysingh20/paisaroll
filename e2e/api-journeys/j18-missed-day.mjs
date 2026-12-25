import { addDays } from './lib/dates.mjs';
import { journey, rs } from './lib/journey.mjs';

await journey('J18: a missed day', { startOn: 2 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.onboard();
  const streak = async () => {
    const { current, best, freezesHeld } = await m.get('/streak');
    return { current, best, freezesHeld };
  };
  const nextDay = async () => {
    await stack.tomorrow();
    await stack.jobs('coins');
  };
  const stateOf = async (day) => (await m.get('/streak')).days.find((d) => d.date === day)?.state;

  await m.once('/streak/freezes'); // the 50 setup coins
  await m.log(m.spend(100, 'food'));
  await nextDay();
  await m.log(m.spend(100, 'food'));
  await nextDay();
  const missed = stack.today();

  j.step('step 2: nothing logged; the 01:00 job uses the freeze');
  await nextDay();
  check.equal('the streak is safe', await streak(), { current: 2, best: 2, freezesHeld: 0 });
  check.equal('the day is frozen', await stateOf(missed), 'frozen');

  j.step('step 5: a spend dated back to it repairs nothing');
  await m.log(m.spend(100, 'food', { entryDate: missed }));
  check.equal('today counts, the missed day does not', await streak(), {
    current: 3,
    best: 3,
    freezesHeld: 0,
  });
  check.equal('still frozen', await stateOf(missed), 'frozen');

  j.step('step 4: one saved that day and sent now does, and the freeze comes back');
  await m.log(
    m.spend(
      100,
      'food',
      { entryDate: missed },
      { occurredAt: `${missed}T18:00:00.000Z` }, // 11:30 pm that day
    ),
  );
  check.equal('the freeze is back', await streak(), { current: 4, best: 4, freezesHeld: 1 });
  check.equal('the day is logged', await stateOf(missed), 'logged');

  j.step('step 3: two missed days: the freeze covers one, then a fresh start');
  await nextDay();
  await nextDay();
  check.equal('one freeze used', await streak(), { current: 4, best: 4, freezesHeld: 0 });
  await nextDay();
  check.equal('the streak ends', await streak(), { current: 0, best: 4, freezesHeld: 0 });
  await m.log(m.spend(100, 'food'));
  check.equal('a new one begins', await streak(), { current: 1, best: 4, freezesHeld: 0 });
  check.equal(
    'all six spends count once',
    (await m.get('/tracker/summary')).balancePaise,
    rs(39_500),
  );
  check.equal('the week strip has 7 days', (await m.get('/streak')).days.length, 7);
  check.equal('it ends today', (await m.get('/streak')).days.at(-1).date, addDays(missed, 4));
});
