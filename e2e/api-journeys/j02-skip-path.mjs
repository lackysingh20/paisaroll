import { addDays, daysBetween, monthsOn } from './lib/dates.mjs';
import { answers, journey, rs } from './lib/journey.mjs';

await journey('J2: "Do it later", then the quiz', { startOn: 10 }, async (j) => {
  const { check, stack } = j;
  const m = j.member();
  await m.signUp();

  j.step('step 3: setup asks the salary, because no quiz has');
  await m.refused('PUT', '/tracker/profile', 400, 'invalid_request', {
    salaryDay: 1,
    balancePaise: rs(40_000),
  });
  const tracker = await m.setUp({
    salaryDay: 1,
    salaryPaise: rs(50_000),
    balancePaise: rs(40_000),
  });
  check.equal('the salary is kept', tracker.salaryPaise, rs(50_000));

  j.step('steps 4-6: the suggested fund is one salary; there is no level and no plan');
  const goal = await m.call('POST', '/goals', 201, { kind: 'emergency' });
  check.equal('one month of salary', goal.targetPaise, rs(50_000));
  await m.refused('GET', '/assessment', 404, 'quiz_not_taken');
  await m.refused('GET', '/plan/current', 404, 'quiz_not_taken');
  check.equal('the quiz is not done', (await m.get('/me')).onboarding.quizCompleted, false);

  j.step('step 7: buckets show what was spent, with no plan beside it');
  await m.log(m.spend(250, 'food'));
  const before = await m.get('/insights/summary');
  check.equal(
    'no planned amounts',
    new Set(before.buckets.map((b) => b.plannedPaise)),
    new Set([null]),
  );
  check.equal(
    'daily needs so far',
    before.buckets.find((b) => b.bucket === 'daily_needs').actualPaise,
    rs(250),
  );
  const s = await m.get('/tracker/summary');
  check.equal('nothing is set aside', s.setAsidePaise, 0);
  check.equal('left until salary', s.leftUntilSalaryPaise, rs(39_750));
  check.equal('lifestyle left is not known', s.lifestyleLeftPaise, null);

  j.step('a custom goal sets its monthly saving aside (PRD §6.18 rule 5)');
  const targetDate = monthsOn(stack.today(), 6);
  await m.call('POST', '/goals', 201, {
    kind: 'custom',
    tile: 'new_phone',
    name: 'New phone',
    targetPaise: rs(12_000),
    targetDate,
  });
  check.equal('₹12,000 in 6 months', (await m.get('/tracker/summary')).setAsidePaise, rs(2_000));

  j.step('steps 8-10: the quiz later; the plan covers this cycle, with an empty Roll');
  const { assessment } = await m.takeQuiz(answers());
  check.equal('the identity', assessment.identity, 'grinder');
  const plan = await m.get('/plan/current');
  const start = monthsOn(stack.today(), 0, 1);
  check.equal('the current cycle', plan.cycle, {
    start,
    end: addDays(monthsOn(start, 1), -1),
  });
  check.equal(
    'the Roll: opening and contribution',
    [plan.roll.openingPaise, plan.roll.contributionPaise],
    [0, rs(2_500)],
  );
  const after = await m.get('/tracker/summary');
  const left = rs(40_000 - 250 - 7_500 - 11_500);
  check.equal('left until salary, with the plan', after.leftUntilSalaryPaise, left);
  check.equal(
    '₹ a day',
    after.perDayPaise,
    Math.floor(left / daysBetween(stack.today(), after.cycle.nextSalaryDate)),
  );
  check.equal(
    'no question is asked twice: the salary',
    (await m.get('/tracker/profile')).salaryPaise,
    rs(50_000),
  );
  check.equal('coins', await m.coinRows(), ['tracker_setup 50', 'first_goal 25']);
});
