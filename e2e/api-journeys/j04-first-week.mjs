import { addDays } from './lib/dates.mjs';
import { journey, rs } from './lib/journey.mjs';

await journey(
  'J4 and J5: the first week, the check-in and the freeze',
  { startOn: 2 },
  async (j) => {
    const { check, stack } = j;
    const m = j.member();
    await m.onboard();
    const first = stack.today();

    for (let day = 1; day <= 6; day += 1) {
      j.step(`day ${day}: ${day === 3 ? '"No spend today"' : 'a ₹100 lunch'}`);
      const event = day === 3 ? m.noSpend() : m.spend(100, 'food');
      const res = await m.log(event);
      check.equal('the streak', res.authoritative.streak.current, day);
      if (day === 3) {
        check.equal(
          'the tap is used once a day',
          (await m.push(m.noSpend())).results[0].code,
          'already_marked',
        );
      }
      await stack.tomorrow();
      await stack.jobs('coins');
    }
    check.equal('6 days in a row pay nothing yet', await m.coinRows(), [
      'tracker_setup 50',
      'no_spend_day 5',
    ]);
    check.equal('no check-in yet', (await m.get('/checkins/current')).checkin, null);

    j.step('J5 steps 1-3: the 7th day');
    const { authoritative } = await m.log(m.spend(100, 'food'));
    check.equal('a 7-day streak', authoritative.streak.current, 7);
    const badge = async () =>
      (await m.get('/badges')).badges.find((b) => b.badge === 'streak_7').earnedAt !== null;
    check.known('R3', 'step 2: +20 coins with the 7th day', authoritative.coins.balance, 75);
    check.known('R3', 'step 2: the 7-Day Streak badge with it', await badge(), true);
    const { checkin } = await m.get('/checkins/current');
    check.equal('the first check-in', [checkin?.first, checkin?.weekEnding], [true, stack.today()]);
    const card = (kind) => checkin.cards.find((c) => c.kind === kind);
    check.equal('your week', card('your_week'), { kind: 'your_week', daysLogged: 7, streak: 7 });
    check.equal(
      'the week strip',
      checkin.weekDays,
      Array.from({ length: 7 }, (_, i) => ({ date: addDays(first, i), state: 'logged' })),
    );
    check.equal('six lunches', card('spending').spentThisWeekPaise, rs(600));
    check.equal('the win', [card('win').win, card('win').days], ['no_spend_days', 1]);

    j.step('J5 step 5: a freeze for 50 coins');
    const bought = await m.once('/streak/freezes');
    check.equal('one freeze held', bought.streak.freezesHeld, 1);
    check.equal('it cost 50', bought.coins.balance, authoritative.coins.balance - 50);
    await m.refused('POST', '/streak/freezes', 409, 'insufficient_coins', undefined, {
      'idempotency-key': crypto.randomUUID(),
    });

    j.step('J5 step 6: Done pays 10 coins, once');
    const done = await m.call('POST', `/checkins/${checkin.id}/complete`, 200);
    check.equal('10 coins', done.coinsAwarded, 10);
    await m.refused('POST', `/checkins/${checkin.id}/complete`, 409, 'checkin_already_completed');

    j.step('after the 01:00 job, twice: everything is paid, once');
    await stack.tomorrow();
    await stack.jobs('coins', 'coins');
    check.equal('the ledger', (await m.coinRows()).sort(), [
      'no_spend_day 5',
      'streak_freeze -50',
      'streak_week 20',
      'tracker_setup 50',
      'weekly_checkin 10',
    ]);
    check.equal('the badge', await badge(), true);
  },
);
