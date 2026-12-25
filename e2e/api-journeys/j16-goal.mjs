import { addDays, monthsOn } from './lib/dates.mjs';
import { journey, rs } from './lib/journey.mjs';

await journey(
  'J16: a goal, its milestones, its reward and the reversal',
  { startOn: 2 },
  async (j) => {
    const { check, stack } = j;
    const m = j.member();
    await m.onboard();
    const start = stack.today();
    const saving = async (id) => (await m.get('/goals')).goals.find((g) => g.id === id);

    j.step('step 1: ₹12,000 for a trip in 6 months');
    const custom = (name, targetPaise) =>
      m.call('POST', '/goals', 201, {
        kind: 'custom',
        tile: 'trip',
        name,
        targetPaise,
        targetDate: monthsOn(start, 6),
      });
    const trip = await custom('Trip', rs(12_000));
    check.equal(
      'a month, and about a day',
      [trip.monthlyTargetPaise, trip.dailyTargetPaise],
      [rs(2_000), rs(67)],
    );

    j.step('steps 2-3: ₹3,000 at a time');
    const balance = (await m.get('/tracker/summary')).balancePaise;
    const quarter = await m.addToGoal(trip.id, 3_000);
    check.equal('25%, 25 coins', [quarter.milestonesCrossed, quarter.coinsAwarded], [[25], 25]);
    check.known(
      'R1',
      'PRD §6.18 rule 2: it left the balance',
      (await m.get('/tracker/summary')).balancePaise,
      balance - rs(3_000),
    );
    await stack.moveTo(addDays(start, 10));
    check.equal('50%', (await m.addToGoal(trip.id, 3_000)).milestonesCrossed, [50]);
    await stack.moveTo(addDays(start, 20));
    check.equal('75%', (await m.addToGoal(trip.id, 3_000)).milestonesCrossed, [75]);

    j.step('step 7: money out and back in crosses nothing twice');
    await m.refused(
      'POST',
      `/goals/${trip.id}/deposits`,
      422,
      'withdrawal_exceeds_saved',
      { direction: 'withdrawal', amountPaise: rs(9_001), depositDate: stack.today() },
      { 'idempotency-key': crypto.randomUUID() },
    );
    await m.addToGoal(trip.id, 1_000, 'withdrawal');
    check.equal('passed milestones stay', (await saving(trip.id)).milestonesReached, [25, 50, 75]);
    const again = await m.addToGoal(trip.id, 1_000);
    check.equal('no coins twice', [again.milestonesCrossed, again.coinsAwarded], [[], 0]);

    j.step('step 4: 100% after 30 days, 4 deposit days and a fresh balance');
    await stack.moveTo(addDays(start, 31));
    await m.call('PUT', '/tracker/balance', 200, { amountPaise: rs(40_000) });
    const done = await m.addToGoal(trip.id, 3_000);
    check.equal(
      'achieved, 250 coins',
      [done.goal.status, done.milestonesCrossed, done.coinsAwarded],
      ['achieved', [100], 250],
    );
    check.ok(
      'the Goal Achiever badge',
      (await m.get('/badges')).badges.find((b) => b.badge === 'goal_achiever')?.earnedAt,
    );

    j.step('step 5: deleting it takes back what is not spent');
    check.equal('50 + 25 + 75 + 250', await m.coins(), 400);
    await m.once('/streak/freezes');
    await m.once('/streak/freezes');
    await m.refused('POST', '/streak/freezes', 409, 'max_freezes_held', undefined, {
      'idempotency-key': crypto.randomUUID(),
    });
    await m.call('DELETE', `/goals/${trip.id}`, 204);
    // The freezes took the oldest 100 coins: setup, the first goal and the 25% milestone. The 50% and
    // 75% ones and the 250 are this goal's rewards of the last 30 days, still unspent (§12.4 rule 6).
    check.equal('its unspent rewards go back', (await m.coinRows()).slice(-3).sort(), [
      'reversal -25',
      'reversal -25',
      'reversal -250',
    ]);
    check.equal('nothing is left, and never less', await m.coins(), 0);

    j.step('step 6: the emergency fund raises the level');
    const fund = await m.call('POST', '/goals', 201, { kind: 'emergency' });
    const up = await m.addToGoal(fund.id, 50_000);
    check.equal('The Grinder becomes The Strategist', up.levelChange, {
      from: 'grinder',
      to: 'strategist',
    });
    check.equal(
      'the assessment says why',
      (await m.get('/assessment')).trigger,
      'emergency_goal_changed',
    );
    await m.refused('POST', '/goals', 409, 'emergency_goal_exists', { kind: 'emergency' });

    j.step('step 1: up to 5 goals beside the fund');
    for (let n = 1; n <= 5; n += 1) await custom(`Trip ${n}`, rs(1_000));
    await m.refused('POST', '/goals', 409, 'goal_limit_reached', {
      kind: 'custom',
      tile: 'trip',
      name: 'Trip 6',
      targetPaise: rs(1_000),
      targetDate: monthsOn(start, 6),
    });
  },
);
